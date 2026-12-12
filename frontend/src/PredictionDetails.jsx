import React from 'react'

const contributions = [
  { label: 'Eosinofili al basale', value: 0.24 },
  { label: 'Sintomi nasali', value: 0.11 },
  { label: 'ACT', value: -0.07 },
]
const decimal = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const signed = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'always' })
const maxContribution = Math.max(...contributions.map(({ value }) => Math.abs(value)))

function TemporalResult({ temporal, retry }) {
  if (temporal.status === 'loading') return <p role="status">Calcolo della traiettoria in corso…</p>
  if (temporal.status === 'error') return (
    <div className="temporal-error">
      <p role="status">Previsione temporale non disponibile.</p>
      <button type="button" className="secondary" onClick={retry}>Riprova il calcolo</button>
    </div>
  )
  const { model, threshold, forecast } = temporal.data
  const crossing = forecast.find(({ value }) => value > threshold)
  const scale = Math.max(threshold, ...forecast.map(({ value }) => value)) * 1.15
  return (
    <>
      <h3>{crossing ? `Primo superamento previsto tra ${crossing.month} mesi` : 'Nessun superamento previsto nelle visite simulate'}</h3>
      <div className="trajectory" aria-hidden="true">
        <span className="trajectory-threshold" style={{ bottom: `calc(30px + (100% - 30px) * ${threshold / scale})` }} />
        {forecast.map(({ month, value }) => (
          <div className="trajectory-column" key={month}>
            <span className="trajectory-bar" data-high={value > threshold} style={{ height: `${value / scale * 100}%` }} />
            <span className="trajectory-label">{month} mesi</span>
          </div>
        ))}
      </div>
      <ul className="forecast-values" aria-label="Valori previsti per visita, in migliaia di cellule per microlitro">
        {forecast.map(({ month, value }) => <li key={month}><span className="visually-hidden">{month} mesi </span><strong>{decimal.format(value)}</strong></li>)}
      </ul>
      <p>{model} · Soglia {decimal.format(threshold)} × 10³ cellule/µL</p>
      <p className="temporal-assumption">Visite ogni 3 mesi dall’ultima misura. Le altre misure restano costanti nella simulazione.</p>
    </>
  )
}

export function PredictionDetails({ temporal, retry }) {
  return (
    <div className="prediction-details">
      <section className="panel detail-panel" aria-labelledby="temporal-title">
        <div className="detail-heading"><h2 id="temporal-title">Previsione temporale</h2></div>
        <TemporalResult temporal={temporal} retry={retry} />
      </section>
      <section className="panel detail-panel" aria-labelledby="explain-title">
        <div className="detail-heading"><h2 id="explain-title">Fattori della previsione</h2><span className="status">Esempio SHAP</span></div>
        <div className="shap-chart" role="group" aria-label="Contributi dimostrativi al punteggio della classe positiva">
          <div className="shap-axis" aria-hidden="true"><span>Verso classe negativa</span><span>0</span><span>Verso classe positiva</span></div>
          <ul className="shap-bars">
            {contributions.map(({ label, value }) => (
              <li key={label}>
                <span className="shap-label">{label}</span>
                <span className="shap-scale" aria-hidden="true">
                  <span className="shap-bar" data-positive={value > 0} style={{ width: `${Math.abs(value) / maxContribution * 45}%` }} />
                </span>
                <strong className="shap-score" data-positive={value > 0}>{signed.format(value)}</strong>
              </li>
            ))}
          </ul>
        </div>
        <p>Contributi SHAP del paziente non disponibili.</p>
      </section>
    </div>
  )
}

