import { LanguageProvider, useLanguage } from './language'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { demoCases, patientName } from './demoCases'
import { sections, toBaseline } from './fields'
import { predict } from './prediction'
import { useForecast } from './useForecast'
import { Manager } from './Manager'
import { Appointment, Access, PatientPlans, SavedPatients, TreatmentReport } from './Operations'
import { PredictionDetails } from './PredictionDetails'
import { localDate, planningMonths, treatmentStatus } from './planning'
import './styles.css'
import './workspace.css'
import './manager.css'

import { FieldGroup } from './FieldGroup'
import { FollowUp } from './FollowUp'
import { Icon } from './Icon'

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
          <div><dt>{t('Soglia')}</dt><dd>{numberFormat.format(result.target.threshold)} {t('× 10³ cellule/µL')}</dd></div>
          <div><dt>{t('Visite')}</dt><dd>T0–T{result.target.lastVisit} ({result.target.months} {t('mesi')})</dd></div>
          <div><dt>{t('Modello')}</dt><dd>{result.model}</dd></div>
        </dl>
      </div>
    </section>
  )
}

function savedPlan(patient) {
  return {
    start: patient.status === 'approved',
    startDate: patient.startDate ?? patient.baselineDate,
    units: String(patient.units || 1),
  }
}

function Doctor({ active, patients, setPatients, today }) {
  const { t } = useLanguage()
  const [view, setView] = useState('directory')
  const [step, setStep] = useState(0)
  const [values, setValues] = useState({})
  const [result, setResult] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [demoId, setDemoId] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [baselineDate, setBaselineDate] = useState(today)
  const [plan, setPlan] = useState({ start: null, startDate: today, units: '1' })
  const doctorPage = useRef(null)
  const activePatient = patients.find(({ id }) => id === selectedId)
  const forecast = useForecast(active && (view === 'sheet' || view === 'report') ? result : null, values, activePatient?.visits)
  const following = Boolean(activePatient?.visits.length)
  const binary = useRef(null)

  function cancelPrediction() {
    binary.current?.abort()
    binary.current = null
    setPending(false)
  }

  useEffect(() => {
    if (active) {
      doctorPage.current.focus()
      window.scrollTo(0, 0)
    }
    else if (view !== 'directory') leaveSheet()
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
    cancelPrediction()
    setValues(nextValues)
    setResult(null)
    setError('')
  }

  function openPatient(patient, destination = 'sheet') {
    cancelPrediction()
    const draft = destination === 'sheet' ? patient.draft : null
    const sheet = draft?.view === 'sheet' ? draft : patient
    setView(draft?.view ?? destination)
    setSelectedId(patient.id)
    setDemoId(sheet.demoId ?? null)
    setValues(sheet.values)
    setResult(sheet.result)
    setError('')
    setBaselineDate(sheet.baselineDate)
    setPlan(sheet.plan ?? savedPlan(patient))
    navigate(sheet.step ?? 0)
  }

  function keepDraft() {
    if (view !== 'sheet') return
    const saved = activePatient && activePatient.status !== 'draft'
    if (saved) {
      const original = savedPlan(activePatient)
      if (result === activePatient.result && values === activePatient.values &&
          baselineDate === activePatient.baselineDate && plan.start === original.start &&
          plan.startDate === original.startDate && plan.units === original.units) return
    } else if (!selectedId && baselineDate === today && !Object.values(values).some(value => value.trim())) return

    const draft = { view, demoId, step, values, baselineDate, result, plan }
    if (selectedId) updatePatient({ draft })
    else {
      const id = crypto.randomUUID()
      setPatients(previous => [...previous, { id, number: previous.length + 1, status: 'draft', visits: [], draft }])
    }
  }

  function leaveSheet() {
    cancelPrediction()
    keepDraft()
    setView('directory')
  }

  function newPatient() {
    keepDraft()
    setView('sheet')
    setSelectedId(null)
    setDemoId(null)
    setBaselineDate(today)
    setPlan({ start: null, startDate: today, units: '1' })
    replaceValues({})
    navigate(0)
  }

  function loadCase(id) {
    const example = demoCases[id]
    const date = (Number(today.slice(0, 4)) - 1) + today.slice(4, 7) + '-15'
    setDemoId(id)
    setBaselineDate(date)
    setPlan({ start: example.start, startDate: date, units: '1' })
    replaceValues(example.baseline)
    navigate(0)
  }

  function savePatient() {
    const id = selectedId ?? crypto.randomUUID()
    const changes = {
      draft: null, demoId,
      continuing: following && plan.start && activePatient.status === 'approved',
      appointment: activePatient?.baselineDate === baselineDate ? activePatient.appointment : null,
      status: treatmentStatus(activePatient, plan.start, today), values, result, baselineDate,
      startDate: plan.start ? plan.startDate : null,
      units: plan.start ? Number(plan.units) : 0,
    }
    setPatients(previous => selectedId
      ? previous.map(patient => patient.id === id ? { ...patient, ...changes } : patient)
      : [...previous, { id, number: previous.length + 1, visits: [], ...changes }])
    setSelectedId(id)
    setView('report')
  }

  function updatePatient(changes) {
    setPatients(previous => previous.map(patient => patient.id === selectedId ? { ...patient, ...changes } : patient))
  }

  function schedule(appointment) {
    updatePatient({ appointment })
  }

  async function submit(event) {
    event.preventDefault()
    if (!lastStep) {
      navigate(step + 1)
      return
    }

    if (binary.current) return
    const controller = new AbortController()
    binary.current = controller
    setPending(true)
    setResult(null)
    setError('')
    try {
      const response = await predict(toBaseline(values), controller.signal)
      if (!controller.signal.aborted) setResult(response)
    } catch {
      if (!controller.signal.aborted) setError('Predizione non disponibile. Controlla i dati e il server locale.')
    } finally {
      if (binary.current === controller) {
        binary.current = null
        setPending(false)
      }
    }
  }

  return (
      <main className="shell doctor" id={active ? 'main' : undefined} ref={doctorPage} tabIndex={-1} hidden={!active}>
        {view === 'followup' ? <FollowUp patient={activePatient} today={today}
          back={leaveSheet} change={draft => updatePatient({ draft: { ...draft, view: 'followup' } })} save={(visit, decision) => {
            if (decision !== undefined) setPlan({ ...plan, start: decision })
            updatePatient({ draft: null, appointment: null, visits: [...activePatient.visits, visit] })
            setView('sheet')
          }} />
          : view === 'report' ? <TreatmentReport patient={activePatient} schedule={schedule} {...forecast}
            back={() => openPatient(activePatient)} directory={leaveSheet} />
          : view !== 'sheet' ? <SavedPatients patients={patients} edit={openPatient}
            create={() => newPatient()} /> : <>
        <div className="page-heading doctor-heading">
          <div className="sheet-title">
            <button type="button" className="secondary back-button" disabled={pending} onClick={leaveSheet}
              aria-label={t('Tutti i pazienti')} title={t('Tutti i pazienti')}><Icon name="back" /></button>
            <div><h1 ref={resultTitle} tabIndex={-1}>{result ? t('Risultati della valutazione') : activePatient ? patientName(t, activePatient) : t('Scheda di valutazione')}</h1>
            {result && (activePatient || demoId) && <p>{demoId ? `${t('Paziente')} ${demoId}` : patientName(t, activePatient)}</p>}
            </div>
          </div>
          <div className="intro-actions">
            {result ? <>
              {!following && <button type="button" className="secondary" onClick={() => { setResult(null); navigate(0) }}>{t('Modifica scheda')}</button>}
              <button type="button" className="secondary" onClick={() => newPatient()}>{t('Apri una nuova scheda')}</button>
            </> : !activePatient && Object.keys(demoCases).map(id =>
              <button key={id} type="button" className="secondary" disabled={pending} aria-pressed={id === demoId}
                onClick={() => loadCase(id)}>
                <Icon name="sheet" size={17} /> {t('Paziente')} {id}
              </button>)}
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
                    onChange={event => {
                      const date = event.target.value
                      setBaselineDate(date)
                      if (!activePatient || plan.startDate === baselineDate || plan.startDate < date) {
                        setPlan({ ...plan, startDate: date })
                      }
                    }} />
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
        {!following && <Result result={result} />}
        <PredictionDetails following={following} shap={result.shap} {...forecast}
          observations={[{ month: 0, value: Number(values.eosinophils) }, ...(activePatient?.visits ?? [])]} />
        <PatientPlans plan={plan} baselineDate={baselineDate} patient={activePatient?.status === 'draft' ? null : activePatient}
          changePlan={change => setPlan({ ...plan, ...change })} save={savePatient} showReport={() => { keepDraft(); openPatient(activePatient, 'report') }} />
        {following && <Appointment patient={activePatient} schedule={schedule} />}
        </>}
        </>}
      </main>
  )
}

function App() {
  const { t, en, locale, setLanguage } = useLanguage()
  const [role, setRole] = useState(null)
  const [patients, setPatients] = useState([])
  const [stock, setStock] = useState(180)
  const [today] = useState(localDate)
  const [orders, setOrders] = useState(() => [
    { id: 'demo-incoming', units: 80, date: planningMonths(today, locale)[1].key + '-12', status: 'ordered' },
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
            {['doctor', 'manager', 'login'].map(key => {
              const label = key === 'manager' ? 'Resource manager' : t(key === 'doctor' ? 'Medico' : 'Accesso demo')
              return <button key={key} type="button" title={label} aria-label={label}
                aria-current={role === key ? 'page' : undefined} onClick={() => setRole(key === 'login' ? null : key)}>
                <Icon name={key} size={22} />
              </button>
            })}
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
        orders={orders} setOrders={setOrders} stock={stock} setStock={setStock} today={today} />}
      {role === 'doctor' && <footer className="shell">DEEP · Applied Data Science Project</footer>}
    </>
  )
}

createRoot(document.getElementById('root')).render(<LanguageProvider><App /></LanguageProvider>)
