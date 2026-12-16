import React, { useState } from 'react'
import { useLanguage } from './language'

function axis(values) {
  const high = Math.max(0, ...values)
  const low = Math.min(0, ...values)
  const rough = Math.max(1, (high - low) / 5)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].find(n => n * power >= rough) * power
  const top = Math.ceil(high / step) * step || step
  const bottom = Math.floor(low / step) * step
  const ticks = Array.from({ length: (top - bottom) / step + 1 }, (_, i) => top - i * step)
  return { ticks, y: value => (top - value) * 100 / (top - bottom) }
}

export function StockChart({ rows, original, shortage, simulating }) {
  const { t, numberFormat } = useLanguage()
  const [active, setActive] = useState(null)
  const { ticks, y } = axis([...rows, ...original].map(row => row.balance))
  const x = i => (i + 0.5) * 100 / rows.length
  const points = data => data.map((row, i) => x(i) + ',' + y(row.balance)).join(' ')
  const format = value => numberFormat.format(value)
  return <section className="panel balance-chart" aria-labelledby="balance-heading">
    <h2 id="balance-heading">{t('Saldo previsto a fine mese')}</h2>
    <div className="balance-legend">
      <span>{t(simulating ? 'Con simulazione' : 'Saldo previsto')} ({t('unità')})</span>
      {simulating && <span className="original">{t('Senza simulazione')}</span>}
      {shortage && <span className="deficit">{t('Primo deficit')}</span>}
    </div>
    <div className="balance-plot" data-count={rows.length}>
      <div className="negative-zone" style={{ top: y(0) + '%' }} />
      {ticks.map(value => <div key={value} className="balance-grid" data-zero={value === 0}
        style={{ top: y(value) + '%' }}><span>{format(value)}</span></div>)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="balance-color" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">
            <stop offset={y(0) + '%'} stopColor="var(--accent)" />
            <stop offset={y(0) + '%'} stopColor="#b65c22" />
          </linearGradient>
        </defs>
        {simulating && <polyline points={points(original)} stroke="#718a90" strokeDasharray="5 5" strokeWidth="2" />}
        <polyline points={points(rows)} stroke="url(#balance-color)" strokeWidth="3" />
      </svg>
      {rows.map((row, i) => {
        const first = row === shortage
        const title = row.label + ' · ' + format(row.balance) + ' ' + t('unità')
        return <div key={row.key} className="balance-month" data-first={first}
          style={{ left: x(i) + '%', '--level': y(row.balance) + '%' }}>
          <button type="button" aria-label={title + (first ? ' · ' + t('Primo deficit') : '')}
            data-negative={row.balance < 0} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
            onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}
            onClick={() => setActive(i)} onKeyDown={e => { if (e.key === 'Escape') setActive(null) }} />
          <span className="month-label">{row.short}</span>
          {active === i && <div className="balance-tip" role="tooltip"
            style={{ '--shift': -x(i) + '%', top: y(row.balance) < 50 ? 'calc(var(--level) + 16px)' : undefined, bottom: y(row.balance) >= 50 ? 'calc(100% - var(--level) + 16px)' : undefined }}>
            <strong>{row.label}</strong>
            <span>{t('Saldo previsto')} <b>{format(row.balance)}</b></span>
            {simulating && <span>{t('Senza simulazione')} <b>{format(original[i].balance)}</b></span>}
            <span>{t('Fabbisogno')} <b>{format(row.demand)}</b></span>
            <span>{t('Consegne attese')} <b>{format(row.incoming)}</b></span>
            {row.simulated > 0 && <span>{t('Simulazione')} <b>+{format(row.simulated)}</b></span>}
          </div>}
        </div>
      })}
    </div>
  </section>
}
