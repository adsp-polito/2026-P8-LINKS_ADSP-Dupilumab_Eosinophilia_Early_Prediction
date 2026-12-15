import { useLanguage } from './language'
import React, { useState } from 'react'
import { allFields } from './fields'
import { visitIndex, visitLabel } from './visits'

const fieldLabels = new Map(allFields.map(field => [field.key, field.label]))

function TemporalResult({ temporal, retry, observations }) {
  const { t, en, locale } = useLanguage()
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 3 })
  const { model, threshold, forecast = [] } = temporal.data ?? {}
  const crossing = forecast.find(({ value }) => value > threshold)
  const points = [...observations, ...forecast]
  const scale = Math.max(threshold ?? 0, ...points.map(({ value }) => value)) || 1
  return (
    <>
      {temporal.status === 'loading' && <p role="status">{t('Calcolo della traiettoria in corso…')}</p>}
      {temporal.status === 'error' && (
        <div className="temporal-error">
          <p role="status">{t('Previsione temporale non disponibile.')}</p>
          <button type="button" className="secondary" onClick={retry}>{t('Riprova il calcolo')}</button>
        </div>
      )}
      {forecast.length > 0 && <h3>{crossing ? `${en ? 'First predicted threshold crossing at' : 'Primo superamento previsto a'} ${visitLabel(t, crossing.month)} ${en ? 'from' : 'da'} T0` : t('Nessun superamento previsto nelle visite simulate')}</h3>}
      <div className="trajectory-legend">
        <span>{t('Osservato')}</span>
        {forecast.length > 0 && <span className="predicted">{t('Predetto')}</span>}
        {threshold != null && <span className="threshold">{t('Soglia')} {decimal.format(threshold)}</span>}
      </div>
      <div className="trajectory-scroll" tabIndex={0} role="region" aria-label={t('Eosinofili per visita')}>
        <ol className="trajectory">
          {points.map(({ month, value }, i) => {
            const predicted = i >= observations.length
            return (
              <li key={month} className="trajectory-column" data-predicted={predicted}>
                <span className="trajectory-plot" aria-hidden="true">
                  <span className="trajectory-bar" data-high={value > threshold} style={{ height: `${value / scale * 90}%` }} />
                  {threshold != null && <span className="trajectory-threshold" style={{ bottom: `${threshold / scale * 90}%` }} />}
                </span>
                <strong>T{visitIndex(month)}</strong>
                <span className="trajectory-label">{t('mese')} {month}</span>
                <span className="visually-hidden">{t(predicted ? 'Predetto' : 'Osservato')} </span>
                <strong className="trajectory-value">{decimal.format(value)}</strong>
              </li>
            )
          })}
        </ol>
      </div>
      <p>{t('Eosinofili')} {t('× 10³ cellule/µL')}{model && ` · ${model}`}</p>
      {forecast.length > 0 && <p className="temporal-assumption">{t('Prossime quattro visite dopo l’ultima misura. I mesi si contano da T0. Le altre misure restano costanti nella simulazione.')}</p>}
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
    </dl>
    <p>{t('I contributi spostano il punteggio binario da T0 verso una delle due classi. La soglia è 0. Il punteggio non è una probabilità.')}</p>
    <div className="shap-chart" role="group" aria-label={t('Contributi SHAP alla predizione binaria')}>
      <div className="shap-axis" aria-hidden="true"><span>{t('Classe 0')}</span><span>0</span><span>{t('Classe 1')}</span></div>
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
    {visible.some(item => item.missing) && <p className="temporal-assumption">{t('Per i campi non rilevati il contributo riflette il trattamento dei valori mancanti del modello.')}</p>}
  </>
}

export function PredictionDetails({ temporal, retry, shap, observations }) {
  const { t } = useLanguage()
  return (
    <div className="prediction-details">
      <section className="panel detail-panel" aria-labelledby="temporal-title">
        <div className="detail-heading"><h2 id="temporal-title">{t('Previsione temporale')}</h2></div>
        <TemporalResult temporal={temporal} retry={retry} observations={observations} />
      </section>
      <section className="panel detail-panel" aria-labelledby="explain-title">
        <div className="detail-heading"><h2 id="explain-title">{t('Fattori della previsione')}</h2><span className="status">SHAP · LinearSVC</span></div>
        <ShapChart shap={shap} />
      </section>
    </div>
  )
}

