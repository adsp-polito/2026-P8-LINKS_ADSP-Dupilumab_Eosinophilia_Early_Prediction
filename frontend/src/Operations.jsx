import React, { useEffect, useRef, useState } from 'react'
import { numberFormat, projectStock } from './planning'

const formatDate = (date) => new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' }).format(new Date(date + 'T12:00:00'))
const statuses = { pending: 'In attesa', approved: 'Approvato', declined: 'Non approvato' }
const orderStatuses = { draft: 'Bozza', ordered: 'In arrivo', received: 'Ricevuto' }

export function Access({ choose }) {
  const main = useRef(null)
  useEffect(() => { main.current.focus() }, [])
  return (
    <main className="shell access" id="main" ref={main} tabIndex={-1}>
      <div className="access-brief">
        <h1>Accesso demo</h1>
        <p>Scegli un’area di lavoro. Puoi passare da una vista all’altra durante la stessa sessione.</p>
        <p className="access-note">Usa dati fittizi nelle schede paziente. Le modifiche della sessione si azzerano al ricaricamento.</p>
      </div>
      <div className="access-options" aria-label="Ruoli della demo">
        <button type="button" className="role-option" onClick={() => choose('doctor')}>
          <span><strong>Medico</strong><small>Compila la scheda, consulta le predizioni e approva il piano terapeutico.</small></span>
          <span className="role-arrow" aria-hidden="true" />
        </button>
        <button type="button" className="role-option" onClick={() => choose('manager')}>
          <span><strong>Resource manager</strong><small>Controlla la copertura di dupilumab e pianifica ordini e consegne.</small></span>
          <span className="role-arrow" aria-hidden="true" />
        </button>
      </div>
    </main>
  )
}

function FollowUp({ patient, today, recordVisit }) {
  return (
    <div className="follow-up">
      <h3>Follow-up</h3>
      <form className="plan-form" onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const fields = new FormData(form)
        recordVisit(patient.id, { date: fields.get('date'), value: Number(fields.get('eosinophils')) })
        form.reset()
      }}>
        <div className="field">
          <label htmlFor="follow-date">Data della visita</label>
          <input id="follow-date" type="date" name="date" min={patient.baselineDate} max={today} defaultValue={today} required />
        </div>
        <div className="field">
          <label htmlFor="follow-eosinophils">Eosinofili osservati (× 10³ cellule/µL)</label>
          <input id="follow-eosinophils" type="number" name="eosinophils" min="0" step="any" required />
        </div>
        <button type="submit" className="secondary">Registra visita</button>
      </form>
      {patient.visits.length > 0 && <ul className="visit-list" aria-label="Visite registrate">
        {patient.visits.map(({ date, value }) =>
          <li key={date}>{formatDate(date)} <strong>{numberFormat.format(value)} × 10³ cellule/µL</strong></li>)}
      </ul>}
    </div>
  )
}

export function SavedPatients({ patients, edit }) {
  return (
    <ul className="saved-plans" aria-label="Schede fittizie salvate">
      {patients.map((patient) => (
        <li key={patient.id}>
          <span><strong>{patient.label}</strong><small>{formatDate(patient.startDate)} · {patient.units} unità al mese</small></span>
          <span className="status" data-status={patient.status}>{statuses[patient.status]}</span>
          <button type="button" className="secondary" onClick={() => edit(patient)}>Apri scheda</button>
        </li>
      ))}
    </ul>
  )
}

export function PatientPlans({ patients, draft, today, changePlan, edit, save, decide, activePatient, recordVisit }) {
  return (
    <section className="panel plans" aria-labelledby="plans-heading">
      <div className="panel-heading">
        <h2 id="plans-heading">Piano terapeutico</h2>
        {draft?.status && <span className="status" data-status={draft.status}>{statuses[draft.status]}</span>}
      </div>
      {draft ? (
        <form className="plan-form" onSubmit={(event) => {
          event.preventDefault()
          if (draft.id) decide(draft.id, 'approved')
          else save()
        }}>
          <div className="field">
            <label htmlFor="plan-start">Data di inizio</label>
            <input id="plan-start" type="date" min={today} required value={draft.startDate}
              onChange={(event) => changePlan({ startDate: event.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="plan-units">Unità al mese</label>
            <input id="plan-units" type="number" min="1" max="99" required value={draft.units}
              onChange={(event) => changePlan({ units: event.target.value })} />
          </div>
          <div className="plan-actions">
            <button type="submit" className="primary">
              {draft.status === 'approved' ? 'Aggiorna piano' : draft.id ? 'Approva piano' : 'Salva in attesa'}
            </button>
            {draft.id && draft.status === 'pending' && (
              <button type="button" className="secondary" onClick={() => decide(draft.id, 'declined')}>Non approvare</button>
            )}
          </div>
        </form>
      ) : <p className="panel-empty">Esegui la predizione binaria per salvare una nuova scheda fittizia.</p>}
      {activePatient && <FollowUp key={activePatient.id} patient={activePatient} today={today} recordVisit={recordVisit} />}
      {patients.length > 0 && <SavedPatients patients={patients} edit={edit} />}
    </section>
  )
}

export function Manager({ patients, cohort, retryCohort, orders, setOrders, stock, setStock, months, today }) {
  const [includePending, setIncludePending] = useState(false)
  const [orderDate, setOrderDate] = useState(today)
  const [orderUnits, setOrderUnits] = useState('')
  const [notice, setNotice] = useState('')
  const main = useRef(null)
  useEffect(() => { main.current.focus() }, [])
  const ready = cohort.status === 'ready'
  const historicalCount = cohort.count ?? 0
  const rows = projectStock({ patients, historicalCount, orders, stock, months, includePending })
  const shortage = rows.find((row) => row.balance < 0)
  const approved = patients.filter((patient) => patient.status === 'approved').length
  const pending = patients.filter((patient) => patient.status === 'pending').length
  const greatestDemand = Math.max(1, ...rows.map((row) => row.demand))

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
      <div className="page-heading"><h1>Scorte di dupilumab</h1><p>Proiezione mensile del fabbisogno, delle consegne e delle unità disponibili.</p></div>
      <dl className="stock-summary">
        <div><dt>Scorte disponibili</dt><dd>{numberFormat.format(stock)} <small>unità</small></dd></div>
        <div><dt>Pazienti approvati</dt><dd>{ready ? numberFormat.format(historicalCount + approved) : '—'}</dd></div>
        <div><dt>Primo ammanco previsto</dt><dd className={shortage && ready ? 'shortage' : ''}>
          {ready ? shortage ? shortage.label : 'Nessuno nei prossimi 6 mesi' : '—'}
        </dd></div>
      </dl>
      <section className="panel projection" aria-labelledby="projection-heading">
        <div className="panel-heading">
          <div><h2 id="projection-heading">Proiezione mensile</h2>
            <p>{ready ? `${historicalCount} pazienti della coorte storica con piani simulati · ${approved} nuovi approvati · ${pending} in attesa` : 'Coorte storica in caricamento'}</p>
          </div>
          <fieldset className="scenario choices">
            <legend>Scenario</legend>
            <label><input className="visually-hidden" type="radio" name="scenario" checked={!includePending}
              onChange={() => setIncludePending(false)} /><span>Solo approvati</span></label>
            <label><input className="visually-hidden" type="radio" name="scenario" checked={includePending}
              onChange={() => setIncludePending(true)} /><span>Includi in attesa</span></label>
          </fieldset>
        </div>
        {cohort.status === 'error' ? (
          <div className="panel-empty" role="status">Coorte storica non disponibile. Avvia il server Python e riprova. <button className="secondary" type="button" onClick={retryCohort}>Riprova</button></div>
        ) : !ready ? <p className="panel-empty" role="status">Caricamento della coorte storica…</p> : (
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Proiezione delle scorte per mese">
            <table className="data-table">
              <thead><tr><th scope="col">Mese</th><th scope="col">Fabbisogno</th><th scope="col">Consegne attese</th><th scope="col">Saldo a fine mese</th></tr></thead>
              <tbody>{rows.map((row) => (
                <tr key={row.key}><th scope="row">{row.label}</th>
                  <td><span className="demand-cell"><span className="demand-track" aria-hidden="true"><span style={{ width: `${row.demand / greatestDemand * 100}%` }} /></span>{numberFormat.format(row.demand)}</span></td>
                  <td>{numberFormat.format(row.incoming)}</td><td className={row.balance < 0 ? 'shortage' : ''}>{numberFormat.format(row.balance)} unità</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <p className="projection-note">Scenario demo. I pazienti storici assorbono un’unità al mese. Il saldo somma consegne e consumi del mese.</p>
      </section>
      <section className="panel orders" aria-labelledby="orders-heading">
        <div className="panel-heading"><div><h2 id="orders-heading">Ordini e consegne</h2><p>Le bozze entrano nella proiezione quando vengono confermate.</p></div></div>
        <form className="plan-form" onSubmit={addOrder}>
          <div className="field"><label htmlFor="order-units">Unità da ordinare</label>
            <input id="order-units" type="number" min="1" max="99999" required value={orderUnits} onChange={(event) => setOrderUnits(event.target.value)} />
          </div>
          <div className="field"><label htmlFor="order-date">Consegna prevista</label>
            <input id="order-date" type="date" min={today} required value={orderDate} onChange={(event) => setOrderDate(event.target.value)} />
          </div>
          <button type="submit" className="primary">Salva bozza d’ordine</button>
        </form>
        <p className="operation-feedback" role="status">{notice}</p>
        {orders.length > 0 && (
          <ul className="saved-plans" aria-label="Ordini della demo">
            {orders.map((order) => (
              <li key={order.id}>
                <span><strong>{numberFormat.format(order.units)} unità</strong><small>{formatDate(order.date)}</small></span>
                <span className="status" data-status={order.status}>{orderStatuses[order.status]}</span>
                {order.status === 'draft' && <button type="button" className="secondary" onClick={() => updateOrder(order, 'ordered')}>Conferma ordine</button>}
                {order.status === 'ordered' && <button type="button" className="secondary" onClick={() => updateOrder(order, 'received')}>Registra consegna</button>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <footer>DEEP · Applied Data Science Project</footer>
    </main>
  )
}

