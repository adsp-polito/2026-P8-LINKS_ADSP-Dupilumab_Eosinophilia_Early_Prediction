import React from 'react'
import { FieldGroup } from './FieldGroup'
import { demoCases, patientName } from './demoCases'
import { sections } from './fields'
import { Icon } from './Icon'
import { useLanguage } from './language'
import { daysBetweenVisits, visitDates, visitIndex, visitLabel, visitMonth } from './visits'

const [profile, labs, scores] = sections
const [base, history, allergies] = profile.groups
const weight = base.fields.find(field => field.key === 'weight')
const groups = [
  { title: labs.title, fields: [weight, ...labs.groups.flatMap(group => group.fields)] },
  { title: scores.title, fields: scores.groups.flatMap(group => group.fields) },
  history, allergies,
]

export function FollowUp({ patient, save, back, change }) {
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
  const date = enteredDate ?? (dates?.booked ? dates.date : '')
  const previousDate = last ? last.date : patient.baselineDate
  const days = daysBetweenVisits(previousDate, date)
  const valid = Boolean(dates) && next !== null
  const estimated = Boolean(editedVisit?.estimated && date === editedVisit.date)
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
        if (valid) {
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
              <input id="follow-date" type="date" value={date}
                onChange={event => {
                  change({ index, date: event.target.value, values })
                }} />
            </div>
          </div>
          {!editedVisit && dates?.date && date !== dates.date &&
            <p>{t(dates.booked ? 'Appuntamento fissato' : 'Data stimata')} · {formatDate(dates.date)}</p>}
          {valid ? <div className="visit-path" aria-live="polite">
              <strong>{visitLabel(t, month)}</strong><Icon name="arrow" />
              <span>{t('Previsione')} · {visitLabel(t, next)} (+{next - month} {t(next - month === 1 ? 'mese' : 'mesi')})</span>
            </div> : <p role="alert">{t('Prima visita disponibile')} · T{first}</p>}
          {days > 0 && !estimated && !last?.estimated &&
            <p>{t('Distanza dalla visita precedente')} · {numberFormat.format(days)} {t(days === 1 ? 'giorno' : 'giorni')}</p>}
        </section>
        {groups.map(group => <section key={group.title}>
          <h2>{t(group.title)}</h2>
          {group === history && <p>{t('Verifica anamnesi, comorbidità e allergeni riportati dalla visita precedente.')}</p>}
          <FieldGroup primary group={group} values={values} update={(key, value) => change({ index, date: enteredDate, values: { ...values, [key]: value } })} />
        </section>)}
        <div className="actions">
          <span className="required-note">{t('* Obbligatorio')}</span>
          <button type="submit" className="primary" disabled={!valid}>{t('Registra visita')} <Icon name="arrow" /></button>
        </div>
      </form>}
    </div>
  </>
}
