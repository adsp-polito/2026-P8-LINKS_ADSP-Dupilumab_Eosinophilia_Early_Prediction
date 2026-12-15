import { useLanguage } from './language'
import React, { useEffect, useRef, useState } from 'react'
import { projectStock } from './planning'
import { calendar, visitIndex, visitLabel, visitMonth } from './visits'

const statuses = { pending: 'In attesa', approved: 'Approvato', declined: 'Non approvato' }
const orderStatuses = { draft: 'Bozza', ordered: 'In arrivo', received: 'Ricevuto' }

export function Access({ choose }) {
  const { t } = useLanguage()
  const main = useRef(null)
  useEffect(() => { main.current.focus() }, [])
  return (
    <main className="shell access" id="main" ref={main} tabIndex={-1}>
      <div className="access-brief">
        <h1>{t('Accesso demo')}</h1>
        <p>{t('Scegli un’area di lavoro. Puoi passare da una vista all’altra durante la stessa sessione.')}</p>
        <p className="access-note">{t('Usa dati fittizi nelle schede paziente. Le modifiche della sessione si azzerano al ricaricamento.')}</p>
      </div>
      <div className="access-options" aria-label={t('Ruoli della demo')}>
        <button type="button" className="role-option" onClick={() => choose('doctor')}>
          <span><strong>{t('Medico')}</strong><small>{t('Compila la scheda, consulta le predizioni e approva il piano terapeutico.')}</small></span>
          <span className="role-arrow" aria-hidden="true" />
        </button>
        <button type="button" className="role-option" onClick={() => choose('manager')}>
          <span><strong>Resource manager</strong><small>{t('Controlla la copertura di dupilumab e pianifica ordini e consegne.')}</small></span>
          <span className="role-arrow" aria-hidden="true" />
        </button>
      </div>
    </main>
  )
}

function FollowUp({ patient, today, recordVisit }) {
  const { t, numberFormat, formatDate } = useLanguage()
  const [index, setIndex] = useState('')
  const [date, setDate] = useState('')
  const month = visitMonth(Number(index))
  const valid = month > 0
  const duplicate = patient.visits.some(visit => visit.month === month)
  const full = patient.visits.length >= 48
  function chooseDate(next) {
    setDate(next)
    if (!next) return
    const [year, m] = next.split('-').map(Number)
    const [year0, m0] = patient.baselineDate.split('-').map(Number)
    const t = visitIndex((year - year0) * 12 + m - m0)
    setIndex(t > 0 ? String(t) : '')
  }
  return (
    <div className="follow-up">
      <h3>{t('Visite di controllo')}</h3>
      <p>T0 · {formatDate(patient.baselineDate)} · {t('Eosinofili basali')} {numberFormat.format(patient.values.eosinophils)} {t('× 10³ cellule/µL')}</p>
      {full ? <p>{t('Raggiunto il limite di 48 visite.')}</p> : <>
      <p>{calendar(t)}</p>
      <form className="plan-form" onSubmit={(event) => {
        event.preventDefault()
        if (!valid || duplicate) return
        const form = event.currentTarget
        const fields = new FormData(form)
        recordVisit(patient.id, { month, date, value: Number(fields.get('eosinophils')) })
        setDate('')
        setIndex('')
        form.reset()
      }}>
        <div className="field">
          <label htmlFor="follow-index">{t('Numero visita T')}{valid && ` · ${t('mese')} ${month}`}</label>
          <input id="follow-index" type="number" min="1" step="1" required placeholder={t('Es. 3 per T3')}
            value={index} onChange={event => { setIndex(event.target.value); setDate('') }} />
        </div>
        <div className="field">
          <label htmlFor="follow-date">{t('Data visita (facoltativa)')}</label>
          <input id="follow-date" type="date" min={patient.baselineDate} max={today} value={date} onChange={event => chooseDate(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="follow-eosinophils">{t('Eosinofili osservati (× 10³ cellule/µL)')}</label>
          <input id="follow-eosinophils" type="number" name="eosinophils" min="0" step="any" required />
        </div>
        <button type="submit" className="primary" disabled={!valid || duplicate}>{t('Registra visita')}</button>
      </form>
      {duplicate && <p role="alert">T{index} {t('già registrata. Scegli un’altra visita.')}</p>}
      {date && !valid && <p role="alert">{t('La data non corrisponde a un mese di controllo previsto da T0.')}</p>}
      </>}
      {patient.visits.length > 0 && <ul className="visit-list" aria-label={t('Visite registrate')}>
        {patient.visits.map(({ month, date, value }) =>
          <li key={month}><span>{visitLabel(t, month)}{date && ' · ' + formatDate(date)}</span> <strong>{numberFormat.format(value)} {t('× 10³ cellule/µL')}</strong></li>)}
      </ul>}
    </div>
  )
}

export function SavedPatients({ patients, edit, back, create, today, recordVisit }) {
  const { t, numberFormat, formatDate } = useLanguage()
  const [expanded, setExpanded] = useState(null)
  return (
    <>
    <div className="page-heading doctor-heading">
      <div><h1>{t('Tutti i pazienti')} ({patients.length})</h1><p>{t('Schede salvate in questa sessione demo')}</p></div>
      <div className="intro-actions">
        {back && <button className="secondary" onClick={back}>{t('Torna alla scheda')}</button>}
        <button className="primary" onClick={create}>{t('Nuovo paziente')}</button>
      </div>
    </div>
    <section className="panel registry" aria-label={t('Elenco pazienti')}>
    {!patients.length ? <p className="panel-empty">{t('Nessun paziente salvato. Completa la valutazione e seleziona “Salva in attesa” per aggiungere una scheda.')}</p> :
    <ul className="saved-plans" aria-label={t('Schede fittizie salvate')}>
      {patients.map((patient) => (
        <li key={patient.id}>
          <span><strong>{t('Paziente demo')} {patient.number}</strong><small>T0 · {formatDate(patient.baselineDate)}</small></span>
          <span>{t('Ultima visita')} · {visitLabel(t, patient.visits.at(-1)?.month ?? 0)}
            <small>{t('Eosinofili')} {numberFormat.format(patient.visits.at(-1)?.value ?? patient.values.eosinophils)} {t('× 10³ cellule/µL')}</small>
          </span>
          <span className="status" data-status={patient.status}>{t(statuses[patient.status])}</span>
          <div className="intro-actions">
          <button type="button" className="secondary" onClick={() => edit(patient)}>{t('Apri scheda')}</button>
          <button type="button" className="secondary" aria-expanded={expanded === patient.id}
            onClick={() => setExpanded(expanded === patient.id ? null : patient.id)}>
            {expanded === patient.id ? t('Chiudi visite') : t('Aggiungi visita')}
          </button>
          </div>
          {expanded === patient.id && <FollowUp patient={patient} today={today} recordVisit={recordVisit} />}
        </li>
      ))}
    </ul>}
    </section>
    </>
  )
}

export function PatientPlans({ draft, today, changePlan, save, decide, activePatient, recordVisit }) {
  const { t } = useLanguage()
  return (
    <section className="panel plans" aria-labelledby="plans-heading">
      <div className="panel-heading">
        <h2 id="plans-heading">{t('Piano terapeutico')}</h2>
        {draft?.status && <span className="status" data-status={draft.status}>{t(statuses[draft.status])}</span>}
      </div>
      {draft ? (
        <form className="plan-form" onSubmit={(event) => {
          event.preventDefault()
          if (draft.id) decide(draft.id, 'approved')
          else save()
        }}>
          <div className="field">
            <label htmlFor="plan-start">{t('Data di inizio')}</label>
            <input id="plan-start" type="date" min={today} required value={draft.startDate}
              onChange={(event) => changePlan({ startDate: event.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="plan-units">{t('Unità al mese')}</label>
            <input id="plan-units" type="number" min="1" max="99" required value={draft.units}
              onChange={(event) => changePlan({ units: event.target.value })} />
          </div>
          <div className="plan-actions">
            <button type="submit" className="primary">
              {draft.status === 'approved' ? t('Aggiorna piano') : draft.id ? t('Approva piano') : t('Salva in attesa')}
            </button>
            {draft.id && draft.status === 'pending' && (
              <button type="button" className="secondary" onClick={() => decide(draft.id, 'declined')}>{t('Non approvare')}</button>
            )}
          </div>
        </form>
      ) : <p className="panel-empty">{t('Esegui la predizione binaria per salvare una nuova scheda fittizia.')}</p>}
      {activePatient && <FollowUp key={activePatient.id} patient={activePatient} today={today} recordVisit={recordVisit} />}
    </section>
  )
}

export function Manager({ patients, cohort, retryCohort, orders, setOrders, stock, setStock, months, today }) {
  const { t, en, numberFormat, formatDate } = useLanguage()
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
      <div className="page-heading"><h1>{t('Scorte di dupilumab')}</h1><p>{t('Proiezione mensile del fabbisogno, delle consegne e delle unità disponibili.')}</p></div>
      <dl className="stock-summary">
        <div><dt>{t('Scorte disponibili')}</dt><dd>{numberFormat.format(stock)} <small>{t('unità')}</small></dd></div>
        <div><dt>{t('Pazienti approvati')}</dt><dd>{ready ? numberFormat.format(historicalCount + approved) : '—'}</dd></div>
        <div><dt>{t('Primo ammanco previsto')}</dt><dd className={shortage && ready ? 'shortage' : ''}>
          {ready ? shortage ? shortage.label : t('Nessuno nei prossimi 6 mesi') : '—'}
        </dd></div>
      </dl>
      <section className="panel projection" aria-labelledby="projection-heading">
        <div className="panel-heading">
          <div><h2 id="projection-heading">{t('Proiezione mensile')}</h2>
            <p>{ready ? en ? `${historicalCount} historical patients with simulated plans · ${approved} newly approved · ${pending} pending` : `${historicalCount} pazienti della coorte storica con piani simulati · ${approved} nuovi approvati · ${pending} in attesa` : t('Coorte storica in caricamento')}</p>
          </div>
          <fieldset className="scenario choices">
            <legend>Scenario</legend>
            <label><input className="visually-hidden" type="radio" name="scenario" checked={!includePending}
              onChange={() => setIncludePending(false)} /><span>{t('Solo approvati')}</span></label>
            <label><input className="visually-hidden" type="radio" name="scenario" checked={includePending}
              onChange={() => setIncludePending(true)} /><span>{t('Includi in attesa')}</span></label>
          </fieldset>
        </div>
        {cohort.status === 'error' ? (
          <div className="panel-empty" role="status">{t('Coorte storica non disponibile. Avvia il server Python e riprova.')} <button className="secondary" type="button" onClick={retryCohort}>{t('Riprova')}</button></div>
        ) : !ready ? <p className="panel-empty" role="status">{t('Caricamento della coorte storica…')}</p> : (
          <div className="table-scroll" tabIndex={0} role="region" aria-label={t('Proiezione delle scorte per mese')}>
            <table className="data-table">
              <thead><tr><th scope="col">{t('Mese')}</th><th scope="col">{t('Fabbisogno')}</th><th scope="col">{t('Consegne attese')}</th><th scope="col">{t('Saldo a fine mese')}</th></tr></thead>
              <tbody>{rows.map((row) => (
                <tr key={row.key}><th scope="row">{row.label}</th>
                  <td><span className="demand-cell"><span className="demand-track" aria-hidden="true"><span style={{ width: `${row.demand / greatestDemand * 100}%` }} /></span>{numberFormat.format(row.demand)}</span></td>
                  <td>{numberFormat.format(row.incoming)}</td><td className={row.balance < 0 ? 'shortage' : ''}>{numberFormat.format(row.balance)} {t('unità')}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <p className="projection-note">{t('Scenario demo. I pazienti storici assorbono un’unità al mese. Il saldo somma consegne e consumi del mese.')}</p>
      </section>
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

