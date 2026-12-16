import React, { useEffect, useRef, useState } from 'react'
import { useLanguage } from './language'
import { usePlanSync } from './usePlanSync'
import { vialCost, planningMonths, projectStock, stockOutlook } from './planning'
import { DeleteDialog } from './DeleteDialog'
import { Icon } from './Icon'
import { StockChart } from './StockChart'

const orderStatuses = { draft: 'Bozza', ordered: 'In arrivo', received: 'Ricevuto' }

function isResourceSummary(data) {
  return Array.isArray(data?.plans) && Array.isArray(data.completed)
}

export function Manager({ orders, setOrders, stock, setStock, today, demoSession }) {
  const { t, locale, numberFormat, formatDate } = useLanguage()
  const [horizon, setHorizon] = useState(6)
  const [delivery, setDelivery] = useState('')
  const [quantity, setQuantity] = useState('')
  const months = planningMonths(today, locale, horizon)
  const [orderDate, setOrderDate] = useState(today)
  const [orderUnits, setOrderUnits] = useState('')
  const [orderToDelete, setOrderToDelete] = useState(null)
  const [editingOrder, setEditingOrder] = useState(null)
  const [notice, setNotice] = useState('')
  const main = useRef(null)
  const orderQuantity = useRef(null)
  useEffect(() => { main.current.focus() }, [])
  const [summary, setSummary] = useState(null)
  const offline = usePlanSync(`/api/resources/plans?demoSession=${demoSession}`, setSummary, isResourceSummary)
  const plans = summary?.plans ?? []
  const completed = summary?.completed ?? []
  const original = projectStock({ plans: [...plans, ...completed], orders, stock, months })
  const received = orders.reduce((total, order) => order.status === 'received' ? total + order.units : total, 0)
  const [previousMonth] = planningMonths(today, locale, 1, -1)
  const opening = { ...previousMonth, balance: stock - received }
  const approved = plans.reduce((sum, plan) => sum + plan.count, 0)
  const month = delivery || original.find(row => row.balance < 0)?.key || months[0].key
  const units = Number(quantity)
  const valid = Number.isInteger(units) && units > 0 && units <= 99999
  const { projection, shortage, coverage } = stockOutlook(original, month, valid ? units : 0)
  const format = value => numberFormat.format(value)
  const euros = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' })
  const cost = vials => euros.format(vialCost(vials))
  const totalDemand = original.reduce((sum, row) => sum + row.demand, 0)
  const totalIncoming = original.reduce((sum, row) => sum + row.incoming, 0)
  const draftDeliveries = new Map()
  for (const order of orders) {
    if (order.status !== 'draft') continue
    const key = order.date.slice(0, 7)
    draftDeliveries.set(key, (draftDeliveries.get(key) ?? 0) + order.units)
  }
  const duration = n => n + ' ' + t(n === 1 ? 'mese' : 'mesi')
  const horizonLabel = months[0].label + ' – ' + months.at(-1).label

  function resetSimulation() {
    setDelivery('')
    setQuantity('')
  }

  function useSimulatedDelivery() {
    setOrderUnits(quantity)
    setOrderDate(month === today.slice(0, 7) ? today : month + '-01')
    orderQuantity.current.focus()
  }

  function addOrder(event) {
    event.preventDefault()
    const units = Number(orderUnits)
    setOrders((previous) => [...previous, { id: crypto.randomUUID(), date: orderDate, units, status: 'draft' }])
    if (valid && units === Number(quantity) && orderDate.slice(0, 7) === month) resetSimulation()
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
      {offline && <p role="alert" className="error">{t('Sincronizzazione non disponibile. I dati potrebbero non essere aggiornati.')}</p>}
      {!summary ? !offline && <p role="status">{t('Caricamento dei piani…')}</p> : <>
      <dl className="stock-summary">
        <div className="panel">
          <dt>{t('Scorte disponibili')}<Icon name="stock" /></dt>
          <dd>{format(stock)} <small>{t('unità')}</small></dd>
          <dd>{t('Giacenza fisica al')} {formatDate(today)}</dd>
        </div>
        <div className="panel">
          <dt>{t('Pazienti approvati')}<Icon name="people" /></dt>
          <dd>{format(approved)}</dd>
          <dd>{t('Piani confermati')}</dd>
        </div>
        <div className="panel">
          <dt>{t('Autonomia stimata')}<Icon name="clock" /></dt>
          <dd>{totalDemand ? (shortage ? '' : '≥ ') + duration(coverage) : '—'}</dd>
          <dd>{t(!totalDemand ? 'Nessun consumo previsto' : valid ? 'Con consegna simulata' : 'Con consegne confermate')}</dd>
        </div>
        <div className="panel" data-alert={Boolean(shortage)}>
          <dt>{t('Primo deficit previsto')}<Icon name={shortage ? 'warning' : 'check'} /></dt>
          <dd>{shortage?.label ?? t('Nessuno')}</dd>
          <dd>{shortage ? format(-shortage.balance) + ' ' + t(shortage.balance === -1 ? 'unità mancante' : 'unità mancanti') + ' · ' + cost(-shortage.balance) : horizonLabel}</dd>
        </div>
      </dl>
      <dl className="stock-costs panel">
        <div><dt>{t('Costo per fiala')}</dt><dd>{cost(1)}</dd></div>
        <div><dt>{t('Valore in magazzino')}</dt><dd>{cost(stock)}</dd></div>
        <div><dt>{t('Fabbisogno')} · {duration(horizon)}</dt><dd>{cost(totalDemand)}</dd></div>
        <div><dt>{t('Consegne attese')} · {duration(horizon)}</dt><dd>{cost(totalIncoming)}</dd></div>
      </dl>
      <div className="stock-analysis">
        <StockChart opening={opening} rows={projection} original={original} shortage={shortage} simulating={valid} />
        <div className="stock-controls">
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
            <input id="simulation-units" type="text" inputMode="numeric" value={quantity}
              placeholder={t('Inserisci quantità')} onChange={event => {
                if (!/^\d*$/.test(event.target.value)) return
                setDelivery(month)
                setQuantity(event.target.value)
              }} />
          </div>
          {valid && <p className="delivery-cost">{t('Costo simulato')} <strong>{cost(units)}</strong></p>}
          {valid && <button type="button" className="primary simulation-to-order" onClick={useSimulatedDelivery}>
            {t('Usa per un ordine')} <Icon name="arrow" size={16} />
          </button>}
          <div className="simulation-result">
            <span role="status">{quantity && !valid ? t('Inserisci un intero da 1 a 99.999.')
              : valid ? t('Saldo finale simulato') : t('Saldo finale previsto')}
              {(!quantity || valid) && <strong>{format(projection.at(-1).balance)} {t('unità')}</strong>}
            </span>
            <button className="secondary" onClick={resetSimulation} disabled={!quantity && !delivery}>{t('Azzera')}</button>
          </div>
        </section>
        </div>
      </div>
      <div className="stock-analysis monthly-analysis">
        <section className="panel projection" aria-labelledby="projection-heading">
          <div className="panel-heading">
            <h2 id="projection-heading">{t('Proiezione mensile')}</h2>
            <span>{valid && <b>{t('Simulazione attiva')} · </b>}{horizonLabel}</span>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label={t('Proiezione delle scorte per mese')}>
            <table className="data-table">
              <thead><tr>{['Mese', 'Fabbisogno', 'Consegne attese', 'Saldo a fine mese', 'Stato'].map(label =>
                <th scope="col" key={label}>{t(label)}</th>)}</tr></thead>
              <tbody>{projection.map(row => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  <td data-label={t('Fabbisogno')}>{format(row.demand)}<span className="row-cost">{cost(row.demand)}</span></td>
                  <td data-label={t('Consegne attese')}>
                    {format(row.incoming)}
                    {draftDeliveries.has(row.key) && <span className="draft-delivery" title={t('Bozza')}>
                      <span className="visually-hidden">{t('Bozza')} </span>+{format(draftDeliveries.get(row.key))}
                    </span>}
                    <span className="row-cost">{cost(row.incoming)}</span>
                    {row.simulated > 0 && <small>+{format(row.simulated)} · {cost(row.simulated)} ({t('simulazione')})</small>}</td>
                  <td data-label={t('Saldo a fine mese')} className={row.balance < 0 ? 'shortage' : ''}>{format(row.balance)} {t('unità')}</td>
                  <td><span className="status" data-level={row.status}>{t(row.status)}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
        <div className="stock-controls">
          <section className="panel orders" aria-labelledby="orders-heading">
            <h2 id="orders-heading">{t('Nuovo ordine')}</h2>
            <form className="order-form" onSubmit={addOrder} aria-labelledby="orders-heading">
              <div className="field"><label htmlFor="order-units">{t('Unità da ordinare')}</label>
                <div className="order-quantity">
                  <input ref={orderQuantity} id="order-units" type="number" min="1" max="99999" required value={orderUnits} onChange={(event) => setOrderUnits(event.target.value)} />
                  <span aria-hidden="true">{t('unità')}</span>
                </div>
              </div>
              <div className="field"><label htmlFor="order-date">{t('Consegna prevista')}</label>
                <input id="order-date" type="date" min={today} required value={orderDate} onChange={(event) => setOrderDate(event.target.value)} />
              </div>
              <output className="order-cost" htmlFor="order-units">
                {t('Costo totale stimato')}
                <strong>{Number.isInteger(+orderUnits) && +orderUnits > 0 && +orderUnits <= 99999 ? cost(+orderUnits) : '—'}</strong>
              </output>
              <button type="submit" className="primary">{t('Crea bozza')}</button>
            </form>
            <p className="operation-feedback" role="status">{t(notice)}</p>
            {orders.length > 0 && (
              <ul className="saved-plans order-list" aria-label={t('Ordini della demo')}>
                {orders.map(order => (
                  <li key={order.id}>
                    {editingOrder?.id === order.id ? (
                      <form className="order-edit" onSubmit={event => {
                        event.preventDefault()
                        setOrders(previous => previous.map(item => item.id === order.id
                          ? { ...item, units: Number(editingOrder.units), date: editingOrder.date } : item))
                        setEditingOrder(null)
                      }}>
                        <div className="field">
                          <label htmlFor="edit-order-units">{t('Unità da ordinare')}</label>
                          <input id="edit-order-units" type="number" min="1" max="99999" required autoFocus
                            value={editingOrder.units} onChange={event => setEditingOrder({ ...editingOrder, units: event.target.value })} />
                        </div>
                        <div className="field">
                          <label htmlFor="edit-order-date">{t('Consegna prevista')}</label>
                          <input id="edit-order-date" type="date" min={order.date < today ? order.date : today} required
                            value={editingOrder.date} onChange={event => setEditingOrder({ ...editingOrder, date: event.target.value })} />
                        </div>
                        <div className="appointment-actions">
                          <button type="submit" className="primary" aria-label={t('Conferma modifica')} title={t('Conferma modifica')}><Icon name="check" /></button>
                          <button type="button" className="secondary" aria-label={t('Annulla modifica')} title={t('Annulla modifica')}
                            onClick={() => setEditingOrder(null)}><Icon name="close" /></button>
                        </div>
                      </form>
                    ) : <>
                      <span><strong>{format(order.units)} {t('unità')}</strong><small>{formatDate(order.date)} · {cost(order.units)}</small></span>
                      <span className="status" data-status={order.status}>{t(orderStatuses[order.status])}</span>
                      {order.status !== 'received' && <div className="order-actions">
                        <button type="button" className="secondary" onClick={() => updateOrder(order, order.status === 'draft' ? 'ordered' : 'received')}>
                          {t(order.status === 'draft' ? 'Conferma ordine' : 'Registra consegna')}
                        </button>
                        <div className="appointment-actions">
                          <button type="button" className="secondary" aria-label={t('Modifica ordine')} title={t('Modifica ordine')}
                            onClick={() => setEditingOrder(order)}><Icon name="pencil" /></button>
                          <button type="button" className="secondary" aria-label={t('Elimina ordine')} title={t('Elimina ordine')} onClick={() => setOrderToDelete(order)}><Icon name="trash" /></button>
                        </div>
                      </div>}
                    </>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      </>}
      {orderToDelete && <DeleteDialog title={t('Eliminare questo ordine?')}
        detail={format(orderToDelete.units) + ' ' + t('unità') + ' · ' + formatDate(orderToDelete.date)}
        onCancel={() => setOrderToDelete(null)} onDelete={() => {
          setOrders(previous => previous.filter(order => order.id !== orderToDelete.id))
          setOrderToDelete(null)
          setNotice('')
        }} />}
      <footer>DEEP · Applied Data Science Project</footer>
    </main>
  )
}
