export const numberFormat = new Intl.NumberFormat('it-IT')

export function localDate() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

export function planningMonths(today) {
  const [year, month] = today.split('-').map(Number)
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(year, month - 1 + index, 1)
    return {
      key: localMonth(date),
      label: new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' }).format(date),
    }
  })
}

function localMonth(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function projectStock({ patients, historicalCount, orders, stock, months, includePending }) {
  let balance = stock
  return months.map((month) => {
    const demand = patients.reduce((total, patient) => {
      const included = patient.status === 'approved' || (includePending && patient.status === 'pending')
      return included && patient.startDate.slice(0, 7) <= month.key ? total + patient.units : total
    }, historicalCount)
    const incoming = orders
      .filter((order) => order.status === 'ordered' && order.date.slice(0, 7) === month.key)
      .reduce((total, order) => total + order.units, 0)
    balance += incoming - demand
    return { ...month, demand, incoming, balance }
  })
}

