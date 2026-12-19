import { daysBetweenVisits, decisionDate, visitDates } from '../src/visits.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { predict, predictTemporal } from '../src/prediction.js'
import { demoCases } from '../src/demoCases.js'
import { temporalInput, toBaseline } from '../src/fields.js'
import { vialCost, reconcilePlans, planningMonths, stockOutlook, projectStock, treatmentStatus } from '../src/planning.js'

test('both requests respect cancellation', async t => {
  const signal = AbortSignal.abort()
  t.mock.method(globalThis, 'fetch', async (_, options) => options.signal.throwIfAborted())
  await assert.rejects(predict({}, signal), { name: 'AbortError' })
  await assert.rejects(predictTemporal('{}', signal), { name: 'AbortError' })
})

test('accepts the six-month binary target and rejects legacy targets', async t => {
  const target = { name: 'TARGET', months: 6, lastVisit: 3, threshold: 0.5 }
  const response = { model: 'LinearSVC', predictedClass: 1, target }
  t.mock.method(globalThis, 'fetch', async () => Response.json(response))

  assert.deepEqual(await predict({}), response)

  response.target = { months: 6, lastVisit: 3, threshold: 0.8 }
  await assert.rejects(predict({}), /non valido/)

  response.target = { ...target, months: 12, lastVisit: 4 }
  await assert.rejects(predict({}), /non valido/)
})

test('stock includes approved plans from their start month and confirmed deliveries only', () => {
  const rows = projectStock({
    stock: 5, months: [{ key: '2026-01' }, { key: '2026-02' }],
    plans: [{ month: '2026-02', count: 1, units: 2 }],
    orders: ['draft', 'ordered', 'received'].map(status => ({ status, date: '2026-02-01', units: 3 })),
  })
  assert.deepEqual(rows.map(row => row.balance), [5, 6])
})

test('follow-up uses the latest measurements, demographic data and separate eosinophil history', () => {
  const request = temporalInput(demoCases[1].baseline, [
    { month: 1, value: 0.6, values: { neutrophils: '7' } },
    { month: 3, value: 0.7, values: { weight: '74', act: '12', eosinophils: '0.7' } },
  ])
  assert.equal(request.baseline.age, 48)
  assert.equal(request.baseline.height, 169)
  assert.equal(request.baseline.weight, 74)
  assert.equal(request.baseline.act, 12)
  assert.equal(request.baseline.neutrophils, null)
  assert.equal(request.baseline.eosinophils, Number(demoCases[1].baseline.eosinophils))
  assert.deepEqual(request.visits, [{ month: 1, eosinophils: 0.6 }, { month: 3, eosinophils: 0.7 }])
})

test('December includes both allocations and January includes only the active plan', () => {
  const months = planningMonths('2026-12-16', 'it-IT', 3)
  const [previous] = planningMonths('2026-12-16', 'it-IT', 1, -1)
  const plans = [
    { month: '2026-12', units: 2 },
    { month: '2026-12', through: '2026-12', units: 2 },
  ]
  const rows = projectStock({ plans, orders: [], stock: 10, months })
  assert.equal(previous.key, '2026-11')
  assert.deepEqual(rows.map(({ demand, balance }) => [demand, balance]), [[4, 6], [2, 4], [2, 2]])
  const empty = projectStock({ plans: [], orders: [], stock: 10, months })
  assert.deepEqual(empty.map(row => row.balance), [10, 10, 10])
})

test('dates respect month ends, appointments, skipped visits and the last visit day', () => {
  assert.equal(daysBetweenVisits('2026-12-01', '2026-12-16'), 15)
  assert.equal(daysBetweenVisits('2026-12-16', '2027-01-03'), 18)
  assert.equal(daysBetweenVisits('', '2027-01-03'), null)
  const patient = { baselineDate: '2024-01-31', visits: [] }
  assert.equal(visitDates(patient, 1).date, '2024-02-29')
  patient.appointment = '2024-02-12'
  assert.equal(visitDates(patient, 1).date, patient.appointment)
  assert.equal(visitDates(patient, 2).date, '2024-04-30')
  patient.appointment = null
  patient.visits.push({ month: 1, date: '2024-02-12' })
  assert.equal(visitDates(patient, 2).date, '2024-04-12')
  assert.equal(visitDates(patient, 1), null)
  patient.visits.push({ month: 12, date: '' })
  assert.equal(visitDates(patient, 5).date, '2025-07-31')
})

test('demo profiles include all baseline fields and known comorbidities', () => {
  for (const { baseline } of Object.values(demoCases)) {
    assert.ok(Object.values(toBaseline(baseline)).every(value => value !== null))
    assert.equal(baseline.comorbidities.split(',').length, Number(baseline.comorbidityCount))
    assert.ok(Number(baseline.eosinophils) < 0.5)
  }
  assert.ok(Number(demoCases[1].followUp.eosinophils) > 0 && Number(demoCases[1].followUp.eosinophils) < 0.5)
  assert.ok(Number(demoCases[3].followUp.eosinophils) > 0.4 && Number(demoCases[3].followUp.eosinophils) < 0.5)
})

test('only an existing treatment that has started can be interrupted', () => {
  const today = '2026-03-01'
  const active = { status: 'approved', startDate: '2026-02-01' }
  assert.equal(treatmentStatus(null, false, today), 'untreated')
  assert.equal(treatmentStatus({ ...active, startDate: '2026-04-01' }, false, today), 'untreated')
  assert.equal(treatmentStatus(active, false, today), 'interrupted')
  assert.equal(treatmentStatus({ status: 'interrupted' }, false, today), 'interrupted')
  assert.equal(treatmentStatus({ status: 'interrupted' }, true, today), 'approved')
})

test('the treatment decision uses the visit date, including month-end estimates', () => {
  const patient = { baselineDate: '2024-01-31', visits: [{ month: 1, date: '2024-02-26' }] }
  assert.equal(decisionDate(patient, patient.baselineDate, '2024-04-01'), '2024-02-26')
  assert.equal(decisionDate(patient, patient.baselineDate, '2024-02-20'), '2024-02-26')
  patient.visits[0].date = ''
  assert.equal(decisionDate(patient, patient.baselineDate, '2024-04-01'), '2024-02-29')
  assert.equal(decisionDate(patient, patient.baselineDate, '2024-02-20'), '2024-02-20')
  assert.equal(decisionDate(null, patient.baselineDate, '2024-04-01'), '2024-01-31')
})

test('a simulation affects only projected balances from the selected month onward', () => {
  const months = planningMonths('2026-12-15', 'it-IT', 12)
  assert.equal(months.at(-1).key, '2027-11')
  const rows = projectStock({ plans: [{ month: '2026-12', count: 1, units: 10 }], stock: 20, orders: [], months })
  const before = structuredClone(rows)
  const base = stockOutlook(rows, '2027-01', 0)
  assert.deepEqual(base.projection.slice(0, 3).map(row => row.status), ['Coperto', 'Scorte basse', 'Deficit'])
  assert.equal(base.coverage, 2)
  assert.equal(base.shortage.balance, -10)
  const scenario = stockOutlook(rows, '2027-01', 25)
  assert.equal(scenario.coverage, 4)
  assert.equal(scenario.shortage.balance, -5)
  assert.equal(scenario.projection[0].balance, 10)
  assert.equal(scenario.projection[1].incoming, 0)
  assert.deepEqual(rows, before)
  const covered = stockOutlook(rows.slice(0, 3), '2027-01', 25)
  assert.equal(covered.shortage, undefined)
  assert.equal(covered.coverage, 3)
})

test('an empty database has no patient demand', () => {
  const rows = projectStock({ plans: [], orders: [], stock: 180, months: planningMonths('2026-12-15') })
  assert.ok(rows.every(row => row.demand === 0 && row.balance === 180))
})

test('allocations reappear after reload without duplicating open records', () => {
  const plans = [{ id: 'a', units: 2, startDate: '2025-12-01' }, { id: 'b', units: 2, startDate: '2025-12-15' }]
  const restored = reconcilePlans([], plans)
  assert.equal(restored.length, 2)
  assert.ok(restored.every(patient => patient.planOnly))
  const rows = reconcilePlans([...restored, { id: 'a', values: { age: 48 } }], plans)
  assert.equal(rows.length, 2)
  assert.equal(rows[1].values.age, 48)
  assert.equal(vialCost(rows.reduce((sum, p) => sum + p.units, 0)), 4000)
  assert.equal(vialCost(0), 0)
  assert.equal(reconcilePlans(rows, []).filter(p => p.status === 'approved').length, 0)
})
