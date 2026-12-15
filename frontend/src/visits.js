import schedule from '../visit_schedule.json' with { type: 'json' }

const { months, interval } = schedule
const last = months.length - 1

export function visitMonth(index) {
  if (!Number.isSafeInteger(index) || index < 0) return null
  const month = months[index] ?? months[last] + (index - last) * interval
  return Number.isSafeInteger(month) ? month : null
}

export function visitIndex(month) {
  if (month <= months[last]) return months.indexOf(month)
  const offset = (month - months[last]) / interval
  return Number.isInteger(offset) ? last + offset : -1
}

export const visitLabel = (t, month) => `T${visitIndex(month)} · ${t('mese')} ${month}`
export const calendar = t => months.map(month => visitLabel(t, month)).join(', ') +
  `, ${t('poi ogni')} ${interval} ${t('mesi')}.`

export function visitDates(patient, index) {
  const last = patient.visits.at(-1)
  const month = visitMonth(index)
  const previous = last?.month ?? 0
  if (month === null || month <= previous) return null
  const [year, m, day] = (last?.date || patient.baselineDate).split('-').map(Number)
  const offset = month - (last?.date ? previous : 0)
  const end = new Date(Date.UTC(year, m - 1 + offset + 1, 0))
  if (!Number.isFinite(end.getTime()) || end.getUTCFullYear() > 9999) return null
  const max = end.toISOString().slice(0, 10)
  const prefix = max.slice(0, 8)
  const estimate = prefix + String(Math.min(day, end.getUTCDate())).padStart(2, '0')
  const booked = index === visitIndex(previous) + 1 && patient.appointment
  return { min: prefix + '01', max, estimate, date: booked || estimate, booked: Boolean(booked) }
}
