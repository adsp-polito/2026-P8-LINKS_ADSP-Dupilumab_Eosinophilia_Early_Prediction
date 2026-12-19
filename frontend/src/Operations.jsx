import { useLanguage } from './language'
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import doctor from './assets/medico.webp'
import manager from './assets/manager.webp'
import { patientName } from './demoCases'
import { sections } from './fields'
import { visitDates, visitIndex, visitLabel, visitMonth } from './visits'

const statuses = { approved: 'Approvato', untreated: 'Trattamento mai iniziato', interrupted: 'Trattamento interrotto' }
const roleImages = { doctor, manager }

export function Access({ choose }) {
  const { t } = useLanguage()
  const main = useRef(null)
  useEffect(() => { main.current.focus() }, [])
  return (
    <main className="shell access" id="main" ref={main} tabIndex={-1}>
      <h1>Demo Login</h1>
      <div className="access-options" aria-label={t('Ruoli della demo')}>
        {['doctor', 'manager'].map(role => (
          <button key={role} type="button" className="role-option" onClick={() => choose(role)}>
            <span className="role-image" data-role={role} aria-hidden="true">
              <img src={roleImages[role]} alt="" />
            </span>
            <span className="role-title">{role === 'doctor' ? t('Medico') : 'Resource manager'}<Icon name="arrow" /></span>
          </button>
        ))}
      </div>
    </main>
  )
}

export function SavedPatients({ offline, patients, edit, create, remove, deleteError }) {
  const { t, numberFormat, formatDate } = useLanguage()
  return (
    <>
    <div className="page-heading doctor-heading">
      <h1 className="directory-title">{t('Tutti i pazienti')} <span>{patients.length}</span></h1>
      <div className="intro-actions">
        <button className="primary" onClick={create}><Icon name="plus" />{t('Nuovo paziente')}</button>
      </div>
    </div>
    {offline && <p role="alert" className="error">{t('Sincronizzazione non disponibile. I dati potrebbero non essere aggiornati.')}</p>}
    {deleteError && <p className="error" role="alert">{t('Eliminazione non riuscita. Controlla il server e riprova.')}</p>}
    {patients.length > 0 && <section className="panel registry" aria-label={t('Elenco pazienti')}>
    <ul className="saved-plans" aria-label={t('Schede fittizie salvate')}>
      {patients.map(patient => {
        const needsAppointment = patient.status === 'approved' && !patient.planOnly &&
          !patient.draft && !patient.appointment && patient.visits.length < 48
        return (
        <li key={patient.id}>
          {patient.planOnly ? <>
            <span><strong>{patientName(t, patient)}</strong><small>{t('Data di inizio')} · {formatDate(patient.startDate)}</small></span>
            <span>{t('Unità al mese')} · {patient.units}<small>{t('Solo piano · scheda clinica non disponibile')}</small></span>
            <span className="status" data-status="approved">{t('Approvato')}</span>
          </> : patient.draft ? <>
          <span><strong>{patientName(t, patient)}</strong></span>
          <span>{t(patient.draft.view === 'followup' ? 'Visita di follow-up'
            : patient.draft.result ? 'Piano terapeutico' : sections[patient.draft.step].title)}</span>
          <span className="status" data-status="draft">{t('Bozza')}</span>
          <div className="intro-actions">
            <button type="button" className="primary" onClick={() => edit(patient)}>
              {t('Riprendi compilazione')} <Icon name="arrow" size={16} />
            </button>
          </div>
          </> : <>
          <span><strong>{patientName(t, patient)}</strong><small>T0 · {formatDate(patient.baselineDate)}</small></span>
          <span>{t('Ultima visita')} · {visitLabel(t, patient.visits.at(-1)?.month ?? 0)}
            <small>{t('Eosinofili')} {numberFormat.format(patient.visits.at(-1)?.value ?? patient.values.eosinophils)} {t('× 10³ cellule/µL')}</small>
          </span>
          <span className="status" data-status={patient.status}>{t(statuses[patient.status])}</span>
          <div className="intro-actions">
          <button type="button" className="secondary" onClick={() => edit(patient)}>{t('Apri scheda')}</button>
          <button type="button" className="secondary" onClick={() => edit(patient, 'report')}>{t('Resoconto')}</button>
          {needsAppointment && <button type="button" className="primary" onClick={() => edit(patient, 'report')}>
            {t('Fissa appuntamento')}
          </button>}
          <button type="button" className={needsAppointment ? 'secondary' : 'primary'} onClick={() => edit(patient, 'followup')}>
            <Icon name="plus" size={16} />{t('Aggiungi visita')}
          </button>
          </div>
          </>}
          <button type="button" className="secondary delete-patient" title={t('Elimina paziente')}
            aria-label={t('Elimina paziente') + ' · ' + patientName(t, patient)} onClick={() => remove(patient)}>
            <Icon name="trash" size={18} />
          </button>
        </li>
        )
      })}
    </ul>
    </section>}
    </>
  )
}

export function PatientPlans({ plan, baselineDate, changePlan, save, patient, showReport }) {
  const { t } = useLanguage()
  const ongoing = patient?.visits.length && patient.status === 'approved'
  const keepPlan = ongoing && plan.startDate === patient.startDate && Number(plan.units) === patient.units
  return (
    <section className="panel decision" aria-labelledby="plans-heading">
      <div className="decision-head">
        <div>
          <h2 id="plans-heading">{t('Piano terapeutico')}</h2>
          <p id="treatment-question">{t(ongoing ? 'Proseguire il trattamento con dupilumab?' : 'Iniziare il trattamento con dupilumab?')}</p>
        </div>
        {patient && <button className="secondary" onClick={showReport}>{t('Resoconto salvato')} <Icon name="arrow" /></button>}
      </div>
      <div className="treatment-options" role="radiogroup" aria-labelledby="treatment-question">
        {[true, false].map(start => (
          <label key={String(start)}>
            <input type="radio" name="treatment" checked={plan.start === start}
              onChange={() => changePlan({ start })} />
            {t(ongoing ? (start ? 'Prosegui trattamento' : 'Non proseguire') : (start ? 'Inizia trattamento' : 'Non iniziare'))}
          </label>
        ))}
      </div>
      {plan.start === false && <div className="plan-form">
        <button type="button" className="primary" onClick={save}>{t('Salva senza trattamento')} <Icon name="arrow" /></button>
      </div>}
      {plan.start && <form className="dosage-card" onSubmit={event => {
        event.preventDefault()
        save(keepPlan)
      }}>
        <h3>{t('Dosaggio')}</h3>
        <div className="plan-form">
          <div className="field">
            <label htmlFor="plan-start">{t('Data di inizio')}</label>
            <input id="plan-start" type="date" min={baselineDate} required value={plan.startDate}
              onChange={event => changePlan({ startDate: event.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="plan-units">{t('Unità al mese')}</label>
            <input id="plan-units" type="number" min="1" max="99" required value={plan.units}
              onChange={event => changePlan({ units: event.target.value })} />
          </div>
          <button type="submit" className="primary">
            {t(keepPlan ? 'Continua con il piano attuale' : patient ? 'Aggiorna piano' : 'Salva piano')}
            <Icon name={keepPlan ? 'check' : 'arrow'} />
          </button>
        </div>
      </form>}
    </section>
  )
}

function ForecastCard({ title, detail, exceeds }) {
  const { t } = useLanguage()
  return <div className="forecast-result" data-crossing={exceeds}>
    <span>{title}</span>
    <strong>{t(exceeds ? 'Superamento previsto' : 'Nessun superamento previsto')}</strong>
    <div>{detail}</div>
  </div>
}

function Appointment({ patient, schedule }) {
  const { t, formatDate } = useLanguage()
  const index = visitIndex(patient.visits.at(-1)?.month ?? 0) + 1
  const [editing, setEditing] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const editLabel = t(editing ? 'Conferma modifica' : 'Modifica appuntamento')
  const cancelLabel = t(editing ? 'Annulla modifica' : 'Elimina appuntamento')
  const dates = visitDates(patient, index)
  if (!dates || patient.visits.length >= 48) return null
  return <form className="appointment panel" data-confirmed={Boolean(dates.booked && confirmed)} onSubmit={event => {
    event.preventDefault()
    if (dates.booked && !editing) return
    schedule(event.currentTarget.elements.appointment.value)
    setEditing(false)
    setConfirmed(true)
  }}>
    <div>
      <h2>{t('Prossimo appuntamento')} · {visitLabel(t, visitMonth(index))}</h2>
      <p role="status" className="appointment-status" data-booked={Boolean(dates.booked)}>
        {dates.booked && <span className="appointment-check"><Icon name="check" size={16} /></span>}
        <span>{t(dates.booked ? 'Appuntamento fissato' : 'Data stimata')} · {formatDate(dates.date)}</span>
      </p>
    </div>
    <div className="field">
      <label htmlFor="appointment">{t('Data appuntamento')}</label>
      <input key={dates.booked + dates.date + editing} autoFocus={editing} readOnly={dates.booked && !editing} id="appointment" name="appointment" type="date" required
        min={dates.min} max={dates.max} defaultValue={dates.date} />
    </div>
    {dates.booked ? <div className="appointment-actions">
      <button key={editLabel} className="primary" type={editing ? 'submit' : 'button'}
        aria-label={editLabel} title={editLabel} onClick={editing ? undefined : () => {
          setConfirmed(false)
          setEditing(true)
        }}>
        <Icon name={editing ? 'check' : 'pencil'} />
      </button>
      <button className="secondary" type="button" aria-label={cancelLabel} title={cancelLabel}
        onClick={() => {
          if (editing) setEditing(false)
          else {
            setConfirmed(false)
            schedule(null)
          }
        }}>
        <Icon name={editing ? 'close' : 'trash'} />
      </button>
    </div> : <button className="primary">{t('Fissa appuntamento')}</button>}
  </form>
}

export function TreatmentReport({ patient, confirmedPlan, schedule, temporal, retry, back, directory }) {
  const { t, formatDate, numberFormat } = useLanguage()
  const { values, visits, result } = patient
  const hasPlan = patient.status === 'approved'
  const decision = hasPlan
    ? (patient.continuing ? 'Trattamento proseguito' : 'Trattamento avviato')
    : statuses[patient.status]
  const last = visits.at(-1)
  const data = temporal.data
  const next = data?.forecast[0]
  const unit = t('× 10³ cellule/µL')
  const format = value => numberFormat.format(value)
  return <>
    <div className="page-heading doctor-heading">
      <div className="sheet-title">
        <button className="secondary back-button" aria-label={t('Tutti i pazienti')} onClick={directory}><Icon name="back" /></button>
        <h1>{t('Resoconto trattamento')}</h1>
      </div>
      <div className="intro-actions">
        <button type="button" className="secondary" onClick={back}>{t('Torna ai risultati')}</button>
      </div>
    </div>
    <section className="panel report">
      <div className="patient-line">
        <div><h2>{patientName(t, patient)}</h2>
          <p>{t(values.sex === 'F' ? 'Femminile' : 'Maschile')} · {values.age} {t('anni')} {t('al basale')} · T0 · {formatDate(patient.baselineDate)}</p>
        </div>
        <div><span>{t('Ultima visita')}</span><strong>{visitLabel(t, last?.month ?? 0)}</strong></div>
        <div><span>{t('Eosinofili')}</span><strong>{format(last?.value ?? values.eosinophils)} <small>{unit}</small></strong></div>
      </div>
      <section className="report-decision" data-status={patient.status} data-confirmed={confirmedPlan}
        aria-labelledby="report-decision-title">
        <span className="report-decision-icon"><Icon name={hasPlan ? 'check' : 'close'} size={22} /></span>
        <div>
          <h3 id="report-decision-title">{t('Decisione del medico')}</h3>
          <strong>{t(decision)}</strong>
          {confirmedPlan && <p role="status">{t('Piano attuale confermato')}</p>}
          {patient.status === 'interrupted' && patient.stopDate &&
            <p>{t('Data di interruzione')} · {formatDate(patient.stopDate)}</p>}
        </div>
      </section>
      {hasPlan && <dl className="report-facts">
          <div><dt>{t('Piano terapeutico')}</dt><dd>Dupilumab</dd></div>
          <div><dt>{t('Data di inizio')}</dt><dd>{formatDate(patient.startDate)}</dd></div>
          <div><dt>{t('Unità al mese')}</dt><dd>{patient.units}</dd></div>
      </dl>}
      <div className="report-forecasts">
        {!last && <ForecastCard title={t('Predizione binaria da T0') + ' · ' + result.target.months + ' ' + t('mesi')}
          detail={`T0–T${result.target.lastVisit} · ${t('Soglia')} ${format(result.target.threshold)} ${unit}`}
          exceeds={result.predictedClass === 1} />}
        {next ? <ForecastCard title={t('Previsione temporale') + ' · ' + visitLabel(t, next.month)}
          detail={`${format(next.value)} ${unit} · ${t('Soglia')} ${format(data.threshold)}`}
          exceeds={next.value > data.threshold} />
          : <div className="report-progress" role="status">{temporal.status === 'error'
            ? <>{t('Previsione temporale non disponibile.')} <button className="secondary" onClick={retry}>{t('Riprova il calcolo')}</button></>
            : t('Calcolo della traiettoria in corso…')}</div>}
      </div>
      {hasPlan && <Appointment patient={patient} schedule={schedule} />}
      <button type="button" className="primary report-return" onClick={directory}>{t('Torna ai Pazienti')}</button>
    </section>
  </>
}

