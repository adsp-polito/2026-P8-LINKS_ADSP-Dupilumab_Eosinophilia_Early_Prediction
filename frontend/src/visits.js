import schedule from '../visit_schedule.json'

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
