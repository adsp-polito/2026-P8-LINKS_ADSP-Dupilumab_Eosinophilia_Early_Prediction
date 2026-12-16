export const vialCost = units => units * 1000

export function localDate() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

export function planningMonths(today, locale = 'it-IT', length = 6, offset = 0) {
  const [year, month] = today.split('-').map(Number)
  const full = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  const short = new Intl.DateTimeFormat(locale, { month: 'short' })
  return Array.from({ length }, (_, index) => {
    const date = new Date(year, month - 1 + offset + index, 1)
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

export function projectStock({ plans, orders, stock, months }) {
  let balance = stock
  return months.map((month) => {
    const demand = plans.reduce((total, plan) =>
      plan.month <= month.key && (!plan.through || month.key <= plan.through) ? total + plan.units : total, 0)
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

export function reconcilePlans(patients, allocations) {
  const remaining = new Map(allocations.map(plan => [plan.id, plan]))
  const records = patients.filter(patient => !patient.planOnly).map(patient => {
    const plan = remaining.get(patient.id)
    if (plan) {
      remaining.delete(patient.id)
      return { ...patient, ...plan, status: 'approved' }
    }
    if (patient.status !== 'approved') return patient
    return { ...patient, status: 'interrupted', units: 0, startDate: null }
  })
  const recovered = Array.from(remaining.values(), plan => ({ ...plan, status: 'approved', planOnly: true }))
  return [...recovered, ...records]
}

