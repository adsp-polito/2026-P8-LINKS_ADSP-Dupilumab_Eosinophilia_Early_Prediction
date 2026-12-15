export function localDate() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

export function planningMonths(today, locale = 'it-IT', length = 6) {
  const [year, month] = today.split('-').map(Number)
  const full = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  const short = new Intl.DateTimeFormat(locale, { month: 'short' })
  return Array.from({ length }, (_, index) => {
    const date = new Date(year, month - 1 + index, 1)
    return {
      key: localMonth(date),
      label: full.format(date),
      short: short.format(date),
    }
  })
}

function localMonth(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function treatmentStatus(patient, start, today) {
  if (start) return 'approved'
  const started = patient?.status === 'approved' && patient.startDate <= today
  return started || patient?.status === 'interrupted' ? 'interrupted' : 'untreated'
}

export function projectStock({ patients, historicalCount, orders, stock, months }) {
  let balance = stock
  return months.map((month) => {
    const demand = patients.reduce((total, patient) => {
      return patient.status === 'approved' && patient.startDate.slice(0, 7) <= month.key ? total + patient.units : total
    }, historicalCount)
    const incoming = orders
      .filter((order) => order.status === 'ordered' && order.date.slice(0, 7) === month.key)
      .reduce((total, order) => total + order.units, 0)
    balance += incoming - demand
    return { ...month, demand, incoming, balance }
  })
}

export function stockOutlook(rows, deliveryMonth, units) {
  const projection = rows.map(row => {
    const simulated = row.key === deliveryMonth ? units : 0
    const balance = row.balance + (row.key >= deliveryMonth ? units : 0)
    const status = balance < 0 ? 'Deficit' : balance < row.demand ? 'Scorte basse' : 'Coperto'
    return { ...row, simulated, balance, status }
  })
  const first = projection.findIndex(row => row.balance < 0)
  return { projection, shortage: projection[first], coverage: first < 0 ? rows.length : first }
}

