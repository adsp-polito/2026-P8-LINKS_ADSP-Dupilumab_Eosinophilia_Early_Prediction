import { useLanguage } from './language'
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { allFields } from './fields'
import { visitIndex, visitLabel, visitMonth } from './visits'

const fieldLabels = new Map(allFields.map(field => [field.key, field.label]))

function TemporalResult({ temporal, retry, observations, extend }) {
  const { t, locale } = useLanguage()
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 3 })
  const { threshold, forecast = [] } = temporal.data ?? {}
  const reduced = temporal.data?.mode === 'reduced'
  const loading = temporal.status === 'loading' || temporal.extending
  const plot = useRef(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  useEffect(() => {
    const element = plot.current
    const update = () => setEdges({
      left: element.scrollLeft > 1,
      right: element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
    })
    element.scrollLeft = element.scrollWidth
    const observer = new ResizeObserver(update)
    observer.observe(element)
    element.addEventListener('scroll', update)
    update()
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', update)
    }
  }, [forecast.length, observations.length, loading])
  const crossing = forecast.find(({ value }) => value > threshold)
  const points = [...observations, ...forecast]
  const scale = Math.max(threshold ?? 0, ...points.map(({ value }) => value)) || 1
  if (loading) points.push({ month: visitMonth(visitIndex(points.at(-1).month) + 1), pending: true })
  return (
    <>
      {temporal.status === 'error' && (
        <div className="temporal-error">
          <p role="status">{t('Previsione temporale non disponibile.')}</p>
          <button type="button" className="secondary" onClick={retry}>{t('Riprova il calcolo')}</button>
        </div>
      )}
      {forecast.length > 0 && <div className="forecast-result" data-crossing={Boolean(crossing)} role="status">
        {reduced ? <><span>{t('Prossima visita')} · {visitLabel(t, forecast[0].month)}</span>
          <strong>{t(crossing ? 'Superamento previsto' : 'Nessun superamento previsto')}</strong></>
          : crossing ? <><span>{t('Primo superamento previsto')}</span><strong>{visitLabel(t, crossing.month)}</strong></>
          : <strong>{t('Nessun superamento previsto nelle visite simulate')}</strong>}
      </div>}
      <div className="trajectory-legend">
        <span>{t('Osservato')}</span>
        {forecast.length > 0 && <span className="predicted">{t('Predetto')}</span>}
        {threshold != null && <span className="threshold">{t('Soglia')} {decimal.format(threshold)}</span>}
      </div>
      <div ref={plot} className="trajectory-scroll" tabIndex={0} role="region" aria-label={t('Eosinofili per visita')}>
        <ol className="trajectory">
          {points.map(({ month, value, pending }, i) => {
            const predicted = i >= observations.length
            return (
              <li key={month} className="trajectory-column" data-predicted={predicted && !pending}>
                <span className="trajectory-plot" aria-hidden="true">
                  <span className={pending ? 'trajectory-bar trajectory-loading' : 'trajectory-bar'}
                    data-high={!pending && value > threshold} style={pending ? undefined : { '--bar-height': `${value / scale * 90}%` }} />
                  {threshold != null && <span className="trajectory-threshold" style={{ bottom: `${threshold / scale * 90}%` }} />}
                </span>
                <strong>T{visitIndex(month)}</strong>
                <span className="trajectory-label">{t('mese')} {month}</span>
                {pending ? <span className="visually-hidden" role="status">{t('Calcolo della traiettoria in corso…')}</span>
                  : <span className="visually-hidden">{t(predicted ? 'Predetto' : 'Osservato')} </span>}
                <strong className="trajectory-value">{pending ? '—' : decimal.format(value)}</strong>
              </li>
            )
          })}
        </ol>
      </div>
      <div className="timeline-actions">
        <small>{t('Eosinofili')} {t('× 10³ cellule/µL')}</small>
        {(edges.left || edges.right) && [-1, 1].map(direction => (
          <button key={direction} className="secondary" disabled={direction < 0 ? !edges.left : !edges.right}
            aria-label={t(direction < 0 ? 'Visite precedenti' : 'Visite successive')}
            onClick={() => plot.current.scrollBy({ left: direction * plot.current.clientWidth * 0.8 })}>
            <Icon name={direction < 0 ? 'back' : 'arrow'} size={17} />
          </button>
        ))}
        {!reduced && forecast.length > 0 && <button className="secondary" disabled={temporal.extending} onClick={extend}>
          {t(temporal.extending ? 'Calcolo…' : 'Altre 4 visite')} <Icon name="plus" size={16} />
        </button>}
      </div>
      {temporal.extensionError && <p role="alert">{t('Previsione temporale non disponibile.')}</p>}
    </>
  )
}

function ShapChart({ shap }) {
  const { t, locale } = useLanguage()
  const [expanded, setExpanded] = useState(false)
  if (!shap?.contributions?.length) return <p>{t('Contributi SHAP del paziente non disponibili.')}</p>
  const { baseValue, score, contributions, referenceSize } = shap
  const signed = new Intl.NumberFormat(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4, signDisplay: 'exceptZero' })
  const max = Math.max(...contributions.map(item => Math.abs(item.value))) || 1
  const visible = expanded ? contributions : contributions.slice(0, 6)
  const csv = [
    'feature,shap_value,missing,base_value,decision_score,reference_size',
    ...contributions.map(({ key, value, missing }) =>
      [key, value, missing, baseValue, score, referenceSize].join(',')),
  ].join('\r\n')

  return <>
    <dl className="shap-summary">
      <div><dt>{t('Media di riferimento')} (n = {referenceSize})</dt><dd>{signed.format(baseValue)}</dd></div>
      <div><dt>{t('Punteggio del paziente')}</dt><dd>{signed.format(score)}</dd></div>
      <div className="shap-delta" data-direction={Math.sign(score - baseValue)}>
        <dt>{t('Δ dalla media')}</dt><dd>{signed.format(score - baseValue)}</dd>
      </div>
    </dl>
    <div className="shap-chart" role="group" aria-label={t('Contributi SHAP alla predizione binaria')}>
      <div className="shap-axis"><span>{t('Non supera')}</span><span>0</span><span>{t('Supera')}</span></div>
      <ul className="shap-bars" id="shap-bars">
        {visible.map(({ key, value, missing }) => (
          <li key={key}>
            <span className="shap-label">{t(fieldLabels.get(key) ?? key)}
              {missing && <small>{t('Non rilevato')}</small>}
            </span>
            <span className="shap-scale" aria-hidden="true">
              <span className="shap-bar" data-positive={value > 0} style={{ width: `${Math.abs(value) / max * 48}%` }} />
            </span>
            <strong className="shap-score" data-positive={value > 0}>{signed.format(value)}</strong>
          </li>
        ))}
      </ul>
    </div>
    <div className="shap-actions">
      <button type="button" className="secondary" aria-expanded={expanded} aria-controls="shap-bars"
        onClick={() => setExpanded(!expanded)}>
        {expanded ? t('Mostra i primi 6') : `${t('Mostra tutti')} (${contributions.length})`}
      </button>
      <a download="DEEP-LinearSVC-SHAP.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}>
        {t('Scarica CSV')}
      </a>
    </div>
  </>
}

export function PredictionDetails({ following, temporal, retry, shap, observations, extend }) {
  const { t } = useLanguage()
  return (
    <div className="prediction-details">
      <section className="panel detail-panel" aria-labelledby="temporal-title">
        <div className="detail-heading"><h2 id="temporal-title">{t('Previsione temporale')}</h2>
          {temporal.data && <span className="status">{temporal.data.model}</span>}
        </div>
        <TemporalResult temporal={temporal} retry={retry} observations={observations} extend={extend} />
      </section>
      {!following && <section className="panel detail-panel" aria-labelledby="explain-title">
        <div className="detail-heading"><h2 id="explain-title">{t('Fattori della previsione')}</h2><span className="status">SHAP · LinearSVC</span></div>
        <ShapChart shap={shap} />
      </section>}
    </div>
  )
}

