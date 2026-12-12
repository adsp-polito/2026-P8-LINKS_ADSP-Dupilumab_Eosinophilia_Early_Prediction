import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { demoValues, isFieldVisible, sections, toBaseline } from './fields'
import { predict, predictTemporal } from './prediction'
import { Access, Manager, PatientPlans, SavedPatients } from './Operations'
import { PredictionDetails } from './PredictionDetails'
import { localDate, planningMonths } from './planning'
import './styles.css'
import './workspace.css'

function Icon({ name, size = 20 }) {
  const paths = {
    pulse: 'M2 12h5l3-7 4 14 3-7h5',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    sheet: 'M7 3h7l4 4v14H6V3h1Zm7 0v5h4M9 12h6m-6 4h6',
    check: 'm5 12 4 4L19 6',
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path pathLength="1" d={paths[name]} /></svg>
}

function Field({ field, value, update }) {
  const { key, label, options, inline, type, required, integer, min, max, unit, hint } = field
  const common = {
    id: key, name: key, value: value ?? '', required,
    onChange: (event) => update(key, event.target.value),
    'aria-describedby': unit ? key + '-unit' : hint ? key + '-hint' : undefined,
  }
  if (inline) {
    const choices = required ? options : [...options, ['', 'Non rilevato']]
    return (
      <fieldset className="choice-field">
        <legend>{label}{required && <span className="required" aria-hidden="true"> *</span>}</legend>
        <div className="choices">
          {choices.map(([code, name]) => (
            <label key={code}>
              <input className="visually-hidden" type="radio" name={key} value={code}
                required={required} checked={(value ?? '') === code} onChange={() => update(key, code)} />
              <span>{name}</span>
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  return (
    <div className="field" data-filled={Boolean(value?.trim())}>
      <label htmlFor={key}>{label}{required && <span className="required" aria-hidden="true"> *</span>}</label>
      {options ? (
        <select {...common}>
          <option value="">Seleziona</option>
          {options.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      ) : (
        <div className="input-wrap">
          <input {...common} type={type} min={type === 'number' ? min ?? 0 : undefined} max={max} placeholder={hint}
            step={type === 'number' ? integer ? 1 : 'any' : undefined} />
          {unit && <span className="unit" id={key + '-unit'}>{unit}</span>}
        </div>
      )}
      {hint && <span className="visually-hidden" id={key + '-hint'}>{hint}</span>}
    </div>
  )
}

function FieldGroup({ group, values, update, pending, primary }) {
  const fields = group.fields.filter((field) => isFieldVisible(field, values))
  const filled = fields.filter(({ key }) => values[key]?.trim()).length
  const controls = (
    <fieldset disabled={pending} className="fields" aria-label={group.title}>
      {fields.map((field) => <Field key={field.key} field={field} value={values[field.key]} update={update} />)}
    </fieldset>
  )
  if (primary) return controls

  return (
    <details className="field-group" onInvalidCapture={(event) => { event.currentTarget.open = true }}>
      <summary>
        <span>{group.title}</span>
        {filled > 0 && <small>{filled} compilati</small>}
      </summary>
      {controls}
    </details>
  )
}

function Result({ result }) {
  const exceedsThreshold = result.predictedClass === 1
  return (
    <section className="result result-summary" data-ready="true" aria-labelledby="result-title">
      <div className="result-head">
        <span className="result-icon"><Icon name="pulse" size={24} /></span>
        <h2 id="result-title">Predizione binaria</h2>
      </div>
      <div className="result-body">
        <div className="result-value" data-exceeds={exceedsThreshold}>
          <strong>{exceedsThreshold ? 'Superamento previsto' : 'Nessun superamento previsto'}</strong>
        </div>
        <dl className="result-summary-meta">
          <div><dt>Soglia</dt><dd>0,8 × 10³ cellule/µL</dd></div>
          <div><dt>Visite</dt><dd>Da T0 a T4</dd></div>
          <div><dt>Modello</dt><dd>{result.model}</dd></div>
        </dl>
      </div>
    </section>
  )
}

function Doctor({ active, patients, setPatients, today }) {
  const [step, setStep] = useState(0)
  const [values, setValues] = useState({})
  const [result, setResult] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [baselineDate, setBaselineDate] = useState(today)
  const [plan, setPlan] = useState({ startDate: today, units: '1' })
  const [temporal, setTemporal] = useState({ status: 'loading' })
  const [temporalAttempt, setTemporalAttempt] = useState(0)
  const doctorPage = useRef(null)
  const activePatient = patients.find(({ id }) => id === selectedId)
  const temporalRequest = result && JSON.stringify({
    baseline: toBaseline(values),
    visits: (activePatient?.visits ?? []).map(({ date, value }) => ({
      month: (Date.parse(date) - Date.parse(baselineDate)) / (86400000 * 30.4375),
      eosinophils: value,
    })),
  })
  const temporalKey = temporalRequest && temporalAttempt + ':' + temporalRequest
  useEffect(() => {
    if (!temporalRequest) return
    const controller = new AbortController()
    setTemporal({ status: 'loading' })
    predictTemporal(temporalRequest, controller.signal).then(
      data => { if (!controller.signal.aborted) setTemporal({ status: 'ready', data, key: temporalKey }) },
      () => { if (!controller.signal.aborted) setTemporal({ status: 'error', key: temporalKey }) },
    )
    return () => controller.abort()
  }, [temporalRequest, temporalKey])
  useEffect(() => { if (active) doctorPage.current.focus() }, [active])
  const resultTitle = useRef(null)
  useEffect(() => { if (active && result) resultTitle.current?.focus() }, [active, result])
  const focusStep = useRef(false)
  const direction = useRef('forward')
  const section = sections[step]
  const lastStep = step === sections.length - 1

  function navigate(index) {
    direction.current = index < step ? 'backward' : 'forward'
    focusStep.current = true
    setStep(index)
  }

  function setHeading(element) {
    if (element && focusStep.current) {
      element.focus()
      focusStep.current = false
    }
  }

  function replaceValues(nextValues) {
    setValues(nextValues)
    setResult(null)
    setError('')
  }

  function openPatient(patient) {
    setSelectedId(patient.id)
    setValues(patient.values)
    setResult(patient.result)
    setError('')
    setBaselineDate(patient.baselineDate)
    setPlan({ startDate: patient.startDate, units: String(patient.units) })
    navigate(0)
  }

  function newPatient(example = {}) {
    setSelectedId(null)
    setBaselineDate(today)
    setPlan({ startDate: today, units: '1' })
    replaceValues(example)
    navigate(0)
  }

  function savePatient() {
    const id = crypto.randomUUID()
    setPatients(previous => [...previous, {
      id, label: 'Paziente demo ' + (previous.length + 1), status: 'pending',
      values, result, baselineDate, startDate: plan.startDate, units: Number(plan.units), visits: [],
    }])
    setSelectedId(id)
  }

  function decide(id, status) {
    setPatients(previous => previous.map(patient => patient.id === id ? {
      ...patient, status, values, result, baselineDate, startDate: plan.startDate, units: Number(plan.units),
    } : patient))
  }

  function recordVisit(id, visit) {
    setPatients(previous => previous.map(patient => patient.id === id ? {
      ...patient, visits: [...patient.visits.filter(({ date }) => date !== visit.date), visit]
        .sort((a, b) => a.date.localeCompare(b.date)),
    } : patient))
  }

  async function submit(event) {
    event.preventDefault()
    if (!lastStep) {
      navigate(step + 1)
      return
    }

    setPending(true)
    setResult(null)
    setError('')
    try {
      setResult(await predict(toBaseline(values)))
    } catch {
      setError('Predizione non disponibile. Controlla i dati e il server locale.')
    } finally {
      setPending(false)
    }
  }

  return (
      <main className="shell doctor" id={active ? 'main' : undefined} ref={doctorPage} tabIndex={-1} hidden={!active}>
        <div className="page-heading doctor-heading">
          <div><h1 ref={resultTitle} tabIndex={-1}>{result ? 'Risultati della valutazione' : activePatient?.label ?? 'Scheda di valutazione'}</h1>
            {result && activePatient && <p>{activePatient.label}</p>}
          </div>
          <div className="intro-actions">
            {result ? <>
              <button type="button" className="secondary" onClick={() => { setResult(null); navigate(0) }}>Modifica scheda</button>
              <button type="button" className="secondary" onClick={() => newPatient()}>Apri una nuova scheda</button>
            </> : <button type="button" className="secondary" disabled={pending} onClick={() => newPatient({ ...demoValues })}>
              <Icon name="sheet" size={17} /> Carica caso fittizio
            </button>}
          </div>
        </div>
        {!result ? <>
          <div className="intake">
            <nav aria-label="Passaggi della scheda" className="steps" data-step={step}>
              <ol>
                {sections.map(({ title }, index) => (
                  <li key={title}>
                    <button type="button" aria-current={index === step ? 'step' : undefined}
                      disabled={index > step || pending} onClick={() => index !== step && navigate(index)}>
                      <span className="step-number">{index < step ? <Icon name="check" size={15} /> : index + 1}</span>
                      {title}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            <form onSubmit={submit} aria-labelledby="section-title">
              <div className="form-content" key={step} data-direction={direction.current}>
                <h2 id="section-title" tabIndex="-1" ref={setHeading}>{section.title}</h2>
                {step === 0 && <div className="field baseline-date">
                  <label htmlFor="baseline-date">Data della visita basale <span className="required" aria-hidden="true">*</span></label>
                  <input id="baseline-date" type="date" value={baselineDate} required
                    max={activePatient?.visits[0]?.date ?? today}
                    onChange={(event) => setBaselineDate(event.target.value)} />
                </div>}
                {section.groups.map((group, index) => (
                  <FieldGroup key={group.title} group={group} values={values} pending={pending} primary={index === 0}
                    update={(key, value) => replaceValues({ ...values, [key]: value })} />
                ))}
              </div>
              <div className="actions">
                <p className="required-note">* Obbligatorio</p>
                {error && <p className="error form-error" role="alert">{error}</p>}
                {step > 0 && <button type="button" className="secondary" disabled={pending} onClick={() => navigate(step - 1)}>Indietro</button>}
                <button type="submit" className="primary" disabled={pending}>
                  {pending ? 'Predizione in corso…' : lastStep ? 'Esegui predizione' : 'Continua'}
                  <Icon name={lastStep ? 'pulse' : 'arrow'} size={18} />
                </button>
              </div>
            </form>
          </div>
          {patients.length > 0 && <section className="panel plans"><div className="panel-heading"><h2>Schede salvate</h2></div>
            <SavedPatients patients={patients} edit={openPatient} /></section>}
        </> : <>
        <Result result={result} />
        <PredictionDetails temporal={temporal.key === temporalKey ? temporal : { status: 'loading' }}
          retry={() => setTemporalAttempt(attempt => attempt + 1)} />
        <PatientPlans patients={patients} draft={result ? { ...plan, id: selectedId, status: activePatient?.status } : null}
          today={today} changePlan={(change) => setPlan({ ...plan, ...change })} edit={openPatient} save={savePatient} decide={decide}
          activePatient={activePatient} recordVisit={recordVisit} />
        </>}
        <footer>DEEP · Applied Data Science Project</footer>
      </main>
  )
}

function App() {
  const [role, setRole] = useState(null)
  const [patients, setPatients] = useState([])
  const [stock, setStock] = useState(180)
  const [today] = useState(localDate)
  const [months] = useState(() => planningMonths(today))
  const [orders, setOrders] = useState(() => [
    { id: 'demo-incoming', units: 80, date: months[1].key + '-12', status: 'ordered' },
  ])
  const [cohort, setCohort] = useState({ status: 'loading' })
  const [cohortAttempt, setCohortAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    async function getCohort() {
      setCohort({ status: 'loading' })
      try {
        const response = await fetch('/api/demo/cohort', { signal: controller.signal })
        if (!response.ok) throw new Error('Coorte non disponibile')
        const { patientCount } = await response.json()
        if (!Number.isInteger(patientCount) || patientCount < 1) throw new Error('Coorte non valida')
        setCohort({ status: 'ready', count: patientCount })
      } catch {
        if (!controller.signal.aborted) setCohort({ status: 'error' })
      }
    }
    getCohort()
    return () => controller.abort()
  }, [cohortAttempt])

  return (
    <>
      <a className="skip" href="#main">Vai al contenuto</a>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand"><span className="brand-mark"><Icon name="pulse" size={23} /></span><strong>DEEP</strong></div>
          <span className="header-detail">Dupilumab Eosinophilia Early Prediction</span>
          {role && <nav className="role-nav" aria-label="Area di lavoro">
            <button type="button" aria-current={role === 'doctor' ? 'page' : undefined} onClick={() => setRole('doctor')}>Medico</button>
            <button type="button" aria-current={role === 'manager' ? 'page' : undefined} onClick={() => setRole('manager')}>Resource manager</button>
            <button type="button" onClick={() => setRole(null)}>Accesso demo</button>
          </nav>}
          {!role && <span className="demo-badge"><i /> Modalità demo</span>}
        </div>
      </header>
      {!role && <Access choose={setRole} />}
      <Doctor active={role === 'doctor'} patients={patients} setPatients={setPatients} today={today} />
      {role === 'manager' && <Manager patients={patients} cohort={cohort} retryCohort={() => setCohortAttempt((attempt) => attempt + 1)}
        orders={orders} setOrders={setOrders} stock={stock} setStock={setStock} months={months} today={today} />}
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
