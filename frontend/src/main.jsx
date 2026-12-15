import { LanguageProvider, useLanguage } from './language'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { demoValues, isFieldVisible, sections, toBaseline } from './fields'
import { predict, predictTemporal } from './prediction'
import { Access, Manager, PatientPlans, SavedPatients } from './Operations'
import { PredictionDetails } from './PredictionDetails'
import { localDate, planningMonths } from './planning'
import { visitMonth } from './visits'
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
  const { t } = useLanguage()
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
        <legend>{t(label)}{required && <span className="required" aria-hidden="true"> *</span>}</legend>
        <div className="choices">
          {choices.map(([code, name]) => (
            <label key={code}>
              <input className="visually-hidden" type="radio" name={key} value={code}
                required={required} checked={(value ?? '') === code} onChange={() => update(key, code)} />
              <span>{t(name)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  return (
    <div className="field" data-filled={Boolean(value?.trim())}>
      <label htmlFor={key}>{t(label)}{required && <span className="required" aria-hidden="true"> *</span>}</label>
      {options ? (
        <select {...common}>
          <option value="">{t('Seleziona')}</option>
          {options.map(([code, name]) => <option key={code} value={code}>{t(name)}</option>)}
        </select>
      ) : (
        <div className="input-wrap">
          <input {...common} type={type} min={type === 'number' ? min ?? 0 : undefined} max={max} placeholder={t(hint)}
            step={type === 'number' ? integer ? 1 : 'any' : undefined} />
          {unit && <span className="unit" id={key + '-unit'}>{t(unit)}</span>}
        </div>
      )}
      {hint && <span className="visually-hidden" id={key + '-hint'}>{t(hint)}</span>}
    </div>
  )
}

function FieldGroup({ group, values, update, pending, primary }) {
  const { t } = useLanguage()
  const fields = group.fields.filter((field) => isFieldVisible(field, values))
  const filled = fields.filter(({ key }) => values[key]?.trim()).length
  const controls = (
    <fieldset disabled={pending} className="fields" aria-label={t(group.title)}>
      {fields.map((field) => <Field key={field.key} field={field} value={values[field.key]} update={update} />)}
    </fieldset>
  )
  if (primary) return controls

  return (
    <details className="field-group" onInvalidCapture={(event) => { event.currentTarget.open = true }}>
      <summary>
        <span>{t(group.title)}</span>
        {filled > 0 && <small>{filled} {t('compilati')}</small>}
      </summary>
      {controls}
    </details>
  )
}

function Result({ result }) {
  const { t, numberFormat } = useLanguage()
  const exceedsThreshold = result.predictedClass === 1
  return (
    <section className="result result-summary" data-ready="true" aria-labelledby="result-title">
      <div className="result-head">
        <span className="result-icon"><Icon name="pulse" size={24} /></span>
        <h2 id="result-title">{t('Predizione binaria da T0')}</h2>
      </div>
      <div className="result-body">
        <div className="result-value" data-exceeds={exceedsThreshold}>
          <strong>{exceedsThreshold ? t('Superamento previsto') : t('Nessun superamento previsto')}</strong>
        </div>
        <dl className="result-summary-meta">
          <div><dt>{t('Soglia')}</dt><dd>{numberFormat.format(0.8)} {t('× 10³ cellule/µL')}</dd></div>
          <div><dt>{t('Visite')}</dt><dd>T0–T4 ({visitMonth(4)} {t('mesi')})</dd></div>
          <div><dt>{t('Modello')}</dt><dd>{result.model}</dd></div>
        </dl>
      </div>
    </section>
  )
}

function Doctor({ active, patients, setPatients, today }) {
  const { t } = useLanguage()
  const [view, setView] = useState('directory')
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
    visits: (activePatient?.visits ?? []).map(({ month, value }) => ({
      month,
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
  useEffect(() => {
    if (active) doctorPage.current.focus()
    else if (view === 'sheet') setView('directory-with-sheet')
  }, [active, view])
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
    setView('sheet')
    setSelectedId(patient.id)
    setValues(patient.values)
    setResult(patient.result)
    setError('')
    setBaselineDate(patient.baselineDate)
    setPlan({ startDate: patient.startDate, units: String(patient.units) })
    navigate(0)
  }

  function newPatient(example = {}) {
    setView('sheet')
    setSelectedId(null)
    setBaselineDate(today)
    setPlan({ startDate: today, units: '1' })
    replaceValues(example)
    navigate(0)
  }

  function savePatient() {
    const id = crypto.randomUUID()
    setPatients(previous => [...previous, {
      id, number: previous.length + 1, status: 'pending',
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
      ...patient, visits: [...patient.visits, visit].sort((a, b) => a.month - b.month),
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
        {view !== 'sheet' ? <SavedPatients patients={patients} edit={openPatient} today={today}
          back={view === 'directory-with-sheet' ? () => setView('sheet') : null} create={() => newPatient()}
          recordVisit={(id, visit) => {
            recordVisit(id, visit)
            openPatient(patients.find(patient => patient.id === id))
          }} /> : <>
        <div className="page-heading doctor-heading">
          <div><h1 ref={resultTitle} tabIndex={-1}>{result ? t('Risultati della valutazione') : activePatient ? `${t('Paziente demo')} ${activePatient.number}` : t('Scheda di valutazione')}</h1>
            {result && activePatient && <p>{t('Paziente demo')} {activePatient.number}</p>}
          </div>
          <div className="intro-actions">
            <button type="button" className="secondary" disabled={pending} onClick={() => setView('directory-with-sheet')}>
              {t('Tutti i pazienti')} ({patients.length})
            </button>
            {result ? <>
              <button type="button" className="secondary" onClick={() => { setResult(null); navigate(0) }}>{t('Modifica scheda')}</button>
              <button type="button" className="secondary" onClick={() => newPatient()}>{t('Apri una nuova scheda')}</button>
            </> : <button type="button" className="secondary" disabled={pending} onClick={() => newPatient({ ...demoValues })}>
              <Icon name="sheet" size={17} /> {t('Carica caso fittizio')}
            </button>}
          </div>
        </div>
        {!result ? <>
          <div className="intake">
            <nav aria-label={t('Passaggi della scheda')} className="steps" data-step={step}>
              <ol>
                {sections.map(({ title }, index) => (
                  <li key={title}>
                    <button type="button" aria-current={index === step ? 'step' : undefined}
                      disabled={index > step || pending} onClick={() => index !== step && navigate(index)}>
                      <span className="step-number">{index < step ? <Icon name="check" size={15} /> : index + 1}</span>
                      {t(title)}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            <form onSubmit={submit} aria-labelledby="section-title">
              <div className="form-content" key={step} data-direction={direction.current}>
                <h2 id="section-title" tabIndex="-1" ref={setHeading}>{t(section.title)}</h2>
                {step === 0 && <div className="field baseline-date">
                  <label htmlFor="baseline-date">{t('Data della visita basale (T0)')} <span className="required" aria-hidden="true">*</span></label>
                  <input id="baseline-date" type="date" value={baselineDate} required
                    max={today} readOnly={Boolean(activePatient?.visits.length)}
                    onChange={(event) => setBaselineDate(event.target.value)} />
                </div>}
                {section.groups.map((group, index) => (
                  <FieldGroup key={group.title} group={group} values={values} pending={pending} primary={index === 0}
                    update={(key, value) => replaceValues({ ...values, [key]: value })} />
                ))}
              </div>
              <div className="actions">
                <p className="required-note">{t('* Obbligatorio')}</p>
                {error && <p className="error form-error" role="alert">{t(error)}</p>}
                {step > 0 && <button type="button" className="secondary" disabled={pending} onClick={() => navigate(step - 1)}>{t('Indietro')}</button>}
                <button type="submit" className="primary" disabled={pending}>
                  {pending ? t('Predizione in corso…') : lastStep ? t('Esegui predizione') : t('Continua')}
                  <Icon name={lastStep ? 'pulse' : 'arrow'} size={18} />
                </button>
              </div>
            </form>
          </div>
        </> : <>
        <Result result={result} />
        <PredictionDetails shap={result.shap} temporal={temporal.key === temporalKey ? temporal : { status: 'loading' }}
          observations={[{ month: 0, value: Number(values.eosinophils) }, ...(activePatient?.visits ?? [])]}
          retry={() => setTemporalAttempt(attempt => attempt + 1)} />
        <PatientPlans draft={{ ...plan, id: selectedId, status: activePatient?.status }}
          today={today} changePlan={(change) => setPlan({ ...plan, ...change })} save={savePatient} decide={decide}
          activePatient={activePatient} recordVisit={recordVisit} />
        </>}
        </>}
        <footer>DEEP · Applied Data Science Project</footer>
      </main>
  )
}

function App() {
  const { t, en, locale, setLanguage } = useLanguage()
  const [role, setRole] = useState(null)
  const [patients, setPatients] = useState([])
  const [stock, setStock] = useState(180)
  const [today] = useState(localDate)
  const months = planningMonths(today, locale)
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
      <a className="skip" href="#main">{t('Vai al contenuto')}</a>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand"><span className="brand-mark"><Icon name="pulse" size={23} /></span><strong>DEEP</strong></div>
          <span className="header-detail">Dupilumab Eosinophilia Early Prediction</span>
          {role && <nav className="role-nav" aria-label={t('Area di lavoro')}>
            <button type="button" aria-current={role === 'doctor' ? 'page' : undefined} onClick={() => setRole('doctor')}>{t('Medico')}</button>
            <button type="button" aria-current={role === 'manager' ? 'page' : undefined} onClick={() => setRole('manager')}>Resource manager</button>
            <button type="button" onClick={() => setRole(null)}>{t('Accesso demo')}</button>
          </nav>}
          {!role && <span className="demo-badge"><i /> {t('Modalità demo')}</span>}
          <button type="button" className="language-toggle" lang={en ? 'it' : 'en'}
            title={en ? 'Passa all’italiano' : 'Switch to English'}
            aria-label={en ? 'Passa all’italiano' : 'Switch to English'}
            onClick={() => setLanguage(en ? 'it' : 'en')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <circle cx="12" cy="12" r="10" /><ellipse cx="12" cy="12" rx="4" ry="10" /><path d="M2 12h20" />
            </svg>
            {en ? 'IT' : 'EN'}
          </button>
        </div>
      </header>
      {!role && <Access choose={setRole} />}
      <Doctor active={role === 'doctor'} patients={patients} setPatients={setPatients} today={today} />
      {role === 'manager' && <Manager patients={patients} cohort={cohort} retryCohort={() => setCohortAttempt((attempt) => attempt + 1)}
        orders={orders} setOrders={setOrders} stock={stock} setStock={setStock} months={months} today={today} />}
    </>
  )
}

createRoot(document.getElementById('root')).render(<LanguageProvider><App /></LanguageProvider>)
