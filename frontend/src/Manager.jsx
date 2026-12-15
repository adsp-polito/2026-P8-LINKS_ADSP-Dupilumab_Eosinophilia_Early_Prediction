import React, { useEffect, useRef, useState } from 'react'
import { useLanguage } from './language'
import { planningMonths, projectStock, stockOutlook } from './planning'
import { Icon } from './Icon'
import { StockChart } from './StockChart'

const orderStatuses = { draft: 'Bozza', ordered: 'In arrivo', received: 'Ricevuto' }

export function Manager({ patients, cohort, retryCohort, orders, setOrders, stock, setStock, today }) {
  const { t, locale, numberFormat, formatDate } = useLanguage()
  const [horizon, setHorizon] = useState(6)
  const [delivery, setDelivery] = useState('')
  const [quantity, setQuantity] = useState('')
  const months = planningMonths(today, locale, horizon)
  const [orderDate, setOrderDate] = useState(today)
  const [orderUnits, setOrderUnits] = useState('')
  const [notice, setNotice] = useState('')
  const main = useRef(null)
  useEffect(() => { main.current.focus() }, [])
  const ready = cohort.status === 'ready'
  const historicalCount = cohort.count ?? 0
  const original = projectStock({ patients, historicalCount, orders, stock, months })
  const approved = patients.filter(patient => patient.status === 'approved').length
  const month = delivery || original.find(row => row.balance < 0)?.key || months[0].key
  const units = Number(quantity)
  const valid = Number.isInteger(units) && units > 0 && units <= 99999
  const simulating = valid && ready
  const { projection, shortage, coverage } = stockOutlook(original, month, simulating ? units : 0)
  const format = value => numberFormat.format(value)
  const duration = n => n + ' ' + t(n === 1 ? 'mese' : 'mesi')
  const horizonLabel = months[0].label + ' – ' + months.at(-1).label

  function resetSimulation() {
    setDelivery('')
    setQuantity('')
  }

  function addOrder(event) {
    event.preventDefault()
    const units = Number(orderUnits)
    setOrders((previous) => [...previous, { id: crypto.randomUUID(), date: orderDate, units, status: 'draft' }])
    setOrderUnits('')
    setNotice('Bozza d’ordine salvata.')
  }

  function updateOrder(order, status) {
    if (status === 'received') setStock((units) => units + order.units)
    setOrders((previous) => previous.map((entry) => entry.id === order.id ? { ...entry, status } : entry))
    setNotice(status === 'received' ? 'Consegna registrata e scorte aggiornate.' : 'Ordine incluso nelle consegne attese.')
  }

  return (
    <main className="shell manager" id="main" ref={main} tabIndex={-1}>
      <div className="stock-heading">
        <h1>{t('Scorte di dupilumab')}</h1>
        <div className="period-picker" role="group" aria-label={t('Orizzonte temporale')}>
          {[3, 6, 12].map(n => <button key={n} type="button" aria-pressed={horizon === n} onClick={() => {
            if (months.findIndex(item => item.key === delivery) >= n) resetSimulation()
            setHorizon(n)
          }}>{duration(n)}</button>)}
        </div>
      </div>
      <dl className="stock-summary">
        <div className="panel">
          <dt>{t('Scorte disponibili')}<Icon name="stock" /></dt>
          <dd>{format(stock)} <small>{t('unità')}</small></dd>
          <dd>{t('Giacenza fisica al')} {formatDate(today)}</dd>
        </div>
        <div className="panel">
          <dt>{t('Pazienti approvati')}<Icon name="people" /></dt>
          <dd>{ready ? format(historicalCount + approved) : '—'}</dd>
          <dd>{ready ? `${format(historicalCount)} ${t('storici')} · ${format(approved)} ${t('nuovi approvati')}` : t('Coorte storica')}</dd>
        </div>
        <div className="panel">
          <dt>{t('Autonomia stimata')}<Icon name="clock" /></dt>
          <dd>{ready ? (shortage ? '' : '≥ ') + duration(coverage) : '—'}</dd>
          <dd>{t(simulating ? 'Con consegna simulata' : 'Con consegne confermate')}</dd>
        </div>
        <div className="panel" data-alert={ready && Boolean(shortage)}>
          <dt>{t('Primo deficit previsto')}<Icon name={!ready ? 'clock' : shortage ? 'warning' : 'check'} /></dt>
          <dd>{ready ? shortage?.label ?? t('Nessuno') : '—'}</dd>
          <dd>{ready && shortage ? format(-shortage.balance) + ' ' + t(shortage.balance === -1 ? 'unità mancante' : 'unità mancanti') : horizonLabel}</dd>
        </div>
      </dl>
      {!ready ? <div className="panel panel-empty" role="status">{cohort.status === 'error'
        ? <>{t('Coorte storica non disponibile. Avvia il server Python e riprova.')} <button className="secondary" type="button" onClick={retryCohort}>{t('Riprova')}</button></>
        : t('Caricamento della coorte storica…')}</div> : <>
        <div className="stock-analysis">
          <StockChart rows={projection} original={original} shortage={shortage} simulating={simulating} />
          <section className="panel simulator" aria-labelledby="simulation-title">
            <h2 id="simulation-title">{t('Simula una consegna')}</h2>
            <p>{t('La simulazione non modifica scorte e ordini.')}</p>
            <div className="field">
              <label htmlFor="simulation-month">{t('Mese di consegna')}</label>
              <select id="simulation-month" value={month} onChange={event => setDelivery(event.target.value)}>
                {months.map(item => <option value={item.key} key={item.key}>{item.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="simulation-units">{t('Quantità')} ({t('unità')})</label>
              <input id="simulation-units" type="number" min="1" max="99999" value={quantity}
                placeholder={t('Inserisci quantità')} onChange={event => {
                  setDelivery(month)
                  setQuantity(event.target.value)
                }} />
            </div>
            <div className="simulation-result">
              <span role="status">{quantity && !valid ? t('Inserisci un intero da 1 a 99.999.')
                : simulating ? t('Saldo finale simulato') : t('Saldo finale previsto')}
                {(!quantity || valid) && <strong>{format(projection.at(-1).balance)} {t('unità')}</strong>}
              </span>
              <button className="secondary" onClick={resetSimulation} disabled={!quantity && !delivery}>{t('Azzera')}</button>
            </div>
          </section>
        </div>
        <section className="panel projection" aria-labelledby="projection-heading">
          <div className="panel-heading">
            <h2 id="projection-heading">{t('Proiezione mensile')}</h2>
            <span>{simulating && <b>{t('Simulazione attiva')} · </b>}{horizonLabel}</span>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label={t('Proiezione delle scorte per mese')}>
            <table className="data-table">
              <thead><tr>{['Mese', 'Fabbisogno', 'Consegne attese', 'Saldo a fine mese', 'Stato'].map(label =>
                <th scope="col" key={label}>{t(label)}</th>)}</tr></thead>
              <tbody>{projection.map(row => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  <td data-label={t('Fabbisogno')}>{format(row.demand)}</td>
                  <td data-label={t('Consegne attese')}>{format(row.incoming)}{row.simulated > 0 && <small> +{format(row.simulated)} {t('simulazione')}</small>}</td>
                  <td data-label={t('Saldo a fine mese')} className={row.balance < 0 ? 'shortage' : ''}>{format(row.balance)} {t('unità')}</td>
                  <td><span className="status" data-level={row.status}>{t(row.status)}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="projection-note">{t('Ogni paziente storico consuma un’unità al mese.')} {t('Scorte basse se il saldo non copre un altro mese allo stesso ritmo. Un saldo negativo indica unità mancanti.')}</p>
        </section>
      </>}
      <section className="panel orders" aria-labelledby="orders-heading">
        <div className="panel-heading"><div><h2 id="orders-heading">{t('Ordini e consegne')}</h2><p>{t('Le bozze entrano nella proiezione quando vengono confermate.')}</p></div></div>
        <form className="plan-form" onSubmit={addOrder}>
          <div className="field"><label htmlFor="order-units">{t('Unità da ordinare')}</label>
            <input id="order-units" type="number" min="1" max="99999" required value={orderUnits} onChange={(event) => setOrderUnits(event.target.value)} />
          </div>
          <div className="field"><label htmlFor="order-date">{t('Consegna prevista')}</label>
            <input id="order-date" type="date" min={today} required value={orderDate} onChange={(event) => setOrderDate(event.target.value)} />
          </div>
          <button type="submit" className="primary">{t('Salva bozza d’ordine')}</button>
        </form>
        <p className="operation-feedback" role="status">{t(notice)}</p>
        {orders.length > 0 && (
          <ul className="saved-plans" aria-label={t('Ordini della demo')}>
            {orders.map((order) => (
              <li key={order.id}>
                <span><strong>{numberFormat.format(order.units)} {t('unità')}</strong><small>{formatDate(order.date)}</small></span>
                <span className="status" data-status={order.status}>{t(orderStatuses[order.status])}</span>
                {order.status === 'draft' && <button type="button" className="secondary" onClick={() => updateOrder(order, 'ordered')}>{t('Conferma ordine')}</button>}
                {order.status === 'ordered' && <button type="button" className="secondary" onClick={() => updateOrder(order, 'received')}>{t('Registra consegna')}</button>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <footer>DEEP · Applied Data Science Project</footer>
    </main>
  )
}
