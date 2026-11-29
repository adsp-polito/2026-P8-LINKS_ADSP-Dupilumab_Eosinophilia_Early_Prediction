import React, { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { demoValues, sections, toBaseline } from './fields'
import { predict } from './prediction'
import './styles.css'

function Icon({ name, size = 20 }) {
  const paths = {
    pulse: 'M2 12h5l3-7 4 14 3-7h5',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    sheet: 'M7 3h7l4 4v14H6V3h1Zm7 0v5h4M9 12h6m-6 4h6',
    info: 'M12 11v5m0-8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
    check: 'm5 12 4 4L19 6',
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path pathLength="1" d={paths[name]} /></svg>
}

function Field({ field, value, update }) {
  const { key, label, options, type, required, integer, min, max, unit, hint } = field
  const common = {
    id: key, name: key, value: value ?? '', required,
    onChange: (event) => update(key, event.target.value),
    'aria-describedby': unit ? key + '-unit' : hint ? key + '-hint' : undefined,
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

function Result({ result, pending, error, titleRef, reset }) {
  return (
    <aside className="result" data-ready={Boolean(result)} aria-labelledby="result-title">
      <div className="result-head">
        <span className="result-icon" key={Boolean(result)}><Icon name="pulse" size={24} /></span>
        <h2 id="result-title" ref={titleRef} tabIndex="-1">Esito della predizione</h2>
      </div>
      <div className="result-body" aria-live="polite" aria-busy={pending}>
        {error ? <p className="error">{error}</p> : pending ? (
          <p>Simulazione in corso…</p>
        ) : result ? (
          <div className="result-value">
            <span className="result-status">Esito dimostrativo</span>
            <strong>{result.predictedClass === 1 ? 'Superamento simulato' : 'Nessun superamento simulato'}</strong>
            <p>Esito fisso di esempio, indipendente dai valori inseriti.</p>
          </div>
        ) : (
          <div className="result-value">
            <strong>In attesa dei dati</strong>
            <p>Completa la scheda basale ed esegui la simulazione per vedere un esempio di esito.</p>
          </div>
        )}
      </div>
      <dl className="result-meta">
        <div><dt>Soglia del target</dt><dd>&gt; 0,8 × 10³ cellule/µL</dd></div>
        <div><dt>Periodo</dt><dd>Durante il trattamento</dd></div>
        <div><dt>Modello</dt><dd>{result?.model ?? 'Da collegare'}</dd></div>
      </dl>
      {result && <div className="result-actions"><button type="button" className="secondary" onClick={reset}>Apri una nuova scheda</button></div>}
      <p className="result-note"><Icon name="info" size={16} />Prototipo per la ricerca</p>
    </aside>
  )
}

function App() {
  const [step, setStep] = useState(0)
  const [values, setValues] = useState({})
  const [result, setResult] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const resultTitle = useRef(null)
  const focusStep = useRef(false)
  const direction = useRef('forward')
  const section = sections[step]
  const lastStep = step === sections.length - 1
  const totalFields = sections.reduce((total, item) => total + item.fields.length, 0)
  const filledFields = Object.values(values).filter((value) => value.trim()).length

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
      resultTitle.current?.focus()
    } catch {
      setError('Simulazione non riuscita. Verifica i dati e riprova.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <a className="skip" href="#main">Vai al contenuto</a>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand"><span className="brand-mark"><Icon name="pulse" size={23} /></span><strong>DEEP</strong></div>
          <span className="header-detail">Dupilumab Eosinophilia Early Prediction</span>
          <span className="demo-badge"><i /> Modalità demo</span>
        </div>
      </header>
      <main className="shell" id="main" tabIndex="-1">
        <div className="intro" data-enter>
          <div><h1>Scheda di valutazione</h1><p>Simula la predizione di eosinofilia durante il trattamento con dupilumab. Usa solo dati fittizi.</p></div>
          <div className="intro-actions">
            <button type="button" className="secondary" disabled={pending} onClick={() => replaceValues({ ...demoValues })}>
              <Icon name="sheet" size={17} /> Carica caso fittizio
            </button>
          </div>
        </div>
        <div className="workspace">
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
                <p>{section.description}</p>
                <fieldset disabled={pending} className="fields" aria-label={section.title}>
                  {section.fields.map((field) => (
                    <Field key={field.key} field={field} value={values[field.key]}
                      update={(key, value) => replaceValues({ ...values, [key]: value })} />
                  ))}
                </fieldset>
                {section.fields.some(({ required }) => required) && <p className="required-note">* Campi obbligatori per la demo</p>}
              </div>
              <div className="actions">
                <div className="completion">
                  <span>{filledFields} di {totalFields} campi compilati</span>
                  <meter min="0" max={totalFields} value={filledFields} aria-label="Campi compilati" />
                </div>
                {step > 0 && <button type="button" className="secondary" disabled={pending} onClick={() => navigate(step - 1)}>Indietro</button>}
                <button type="submit" className="primary" disabled={pending}>
                  {pending ? 'Simulazione in corso…' : lastStep ? 'Esegui simulazione' : 'Continua'}
                  <Icon name={lastStep ? 'pulse' : 'arrow'} size={18} />
                </button>
              </div>
            </form>
          </div>
          <Result result={result} pending={pending} error={error} titleRef={resultTitle} reset={() => {
            replaceValues({})
            navigate(0)
          }} />
        </div>
        <footer>DEEP · Applied Data Science Project</footer>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)

