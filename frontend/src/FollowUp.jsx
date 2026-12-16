import React from 'react'
import { FieldGroup } from './FieldGroup'
import { demoCases, patientName } from './demoCases'
import { sections } from './fields'
import { Icon } from './Icon'
import { useLanguage } from './language'
import { visitDates, visitIndex, visitLabel, visitMonth } from './visits'

const [profile, labs, scores] = sections
const [base, history, allergies] = profile.groups
const weight = base.fields.find(field => field.key === 'weight')
const groups = [
  { title: labs.title, fields: [weight, ...labs.groups.flatMap(group => group.fields)] },
  { title: scores.title, fields: scores.groups.flatMap(group => group.fields) },
  history, allergies,
]

export function FollowUp({ patient, today, save, back, change }) {
  const { t, formatDate, numberFormat } = useLanguage()
  const editedVisit = patient.draft?.editing ? patient.visits.at(-1) : null
  const visits = editedVisit ? patient.visits.slice(0, -1) : patient.visits
  const last = visits.at(-1)
  const previous = last?.month ?? 0
  const first = visitIndex(previous) + 1
  const example = demoCases[patient.demoId]
  const source = last?.values ?? patient.values
  const { index = String(first), date: enteredDate, values = Object.fromEntries(
    [...history.fields, ...allergies.fields].map(({ key }) => [key, source[key] ?? ''])
  ) } = patient.draft ?? {}
  const month = visitMonth(Number(index))
  const next = visitMonth(Number(index) + 1)
  const dates = visitDates(editedVisit ? { ...patient, visits, appointment: null } : patient, Number(index))
  const date = enteredDate ?? dates?.date ?? ''
  const valid = Boolean(dates) && next !== null
  const estimated = editedVisit && enteredDate === editedVisit.date
    ? editedVisit.estimated : enteredDate === undefined && dates && !dates.booked
  const serial = date => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7))
  const mismatch = date && serial(date) - serial(patient.baselineDate) !== month
  const full = visits.length >= 48

  return <>
    <div className="page-heading doctor-heading">
      <div className="sheet-title">
        <button className="secondary back-button" aria-label={t('Tutti i pazienti')} onClick={back}><Icon name="back" /></button>
        <div><h1>{t('Visita di follow-up')}</h1><p>{patientName(t, patient)} · T0 · {formatDate(patient.baselineDate)}</p></div>
      </div>
      {!editedVisit && example?.followUp && first === 1 && <button type="button" className="secondary"
        onClick={() => change({ index: '1', date: index === '1' ? enteredDate : undefined, values: example.followUp })}>
        <Icon name="sheet" size={17} /> {patientName(t, patient)}
      </button>}
    </div>
    <div className="follow-layout">
      <aside className="panel timeline">
        <h2>{t('Storico visite')}</h2>
        <p>{t('Eosinofili')} · {t('× 10³ cellule/µL')}</p>
        <ol>{[{ month: 0, date: patient.baselineDate, value: patient.values.eosinophils }, ...visits].map(item =>
          <li key={item.month}><span>{visitLabel(t, item.month)}{item.date && <small>{formatDate(item.date)}{item.estimated && ' · ' + t('Data stimata')}</small>}</span>
            <strong>{numberFormat.format(item.value)}</strong></li>)}</ol>
      </aside>
      {full ? <p>{t('Raggiunto il limite di 48 visite.')}</p> :
      <form className="panel follow-form" onSubmit={event => {
        event.preventDefault()
        if (valid && !mismatch) {
          const decision = !editedVisit && month === 1 && values === example?.followUp ? example.continueTreatment : undefined
          save({ month, date, estimated, values, value: Number(values.eosinophils) }, decision)
        }
      }}>
        <section>
          <h2>{t('Visita corrente')}</h2>
          <div className="fields">
            <div className="field">
              <label htmlFor="follow-index">{t('Numero visita T')} *</label>
              <input id="follow-index" type="number" min={first} required value={index} readOnly={Boolean(editedVisit)}
                onChange={event => { change({ index: event.target.value, values }) }} />
            </div>
            <div className="field">
              <label htmlFor="follow-date">{t('Data visita (facoltativa)')}
                {estimated ? ' · ' + t('Data stimata') : dates?.booked && date === dates.date ? ' · ' + t('Appuntamento fissato') : ''}
              </label>
              <input id="follow-date" type="date" min={patient.baselineDate} max={today} value={date}
                onChange={event => {
                  const value = event.target.value
                  const i = visitIndex(serial(value) - serial(patient.baselineDate))
                  change({ index: !editedVisit && value && i >= first ? String(i) : index, date: value, values })
                }} />
            </div>
          </div>
          {date > today && <p role="status">{t('La data è futura. Per registrare la visita indica la data effettiva o lascia il campo vuoto.')}</p>}
          {mismatch ? <p role="alert">{t('La data deve corrispondere a una visita successiva nel calendario di T0.')}</p>
            : valid ? <div className="visit-path" aria-live="polite">
              <strong>{visitLabel(t, month)}</strong><Icon name="arrow" />
              <span>{t('Previsione')} · {visitLabel(t, next)} (+{next - month} {t(next - month === 1 ? 'mese' : 'mesi')})</span>
            </div> : <p role="alert">{t('Prima visita disponibile')} · T{first}</p>}
        </section>
        {groups.map(group => <section key={group.title}>
          <h2>{t(group.title)}</h2>
          {group === history && <p>{t('Verifica anamnesi, comorbidità e allergeni riportati dalla visita precedente.')}</p>}
          <FieldGroup primary group={group} values={values} update={(key, value) => change({ index, date: enteredDate, values: { ...values, [key]: value } })} />
        </section>)}
        <div className="actions">
          <span className="required-note">{t('* Obbligatorio')}</span>
          <button type="submit" className="primary" disabled={!valid || Boolean(mismatch)}>{t('Registra visita')} <Icon name="arrow" /></button>
        </div>
      </form>}
    </div>
  </>
}
