import React, { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { allFields, demoValues, isFieldVisible, sections, toBaseline } from './fields'
import { predict } from './prediction'
import './styles.css'

const patientCases = import.meta.env.MODE === 'patient-demo'
  ? import.meta.glob('./patient-cases.local.json', { eager: true, import: 'default' })['./patient-cases.local.json'] ?? []
  : []
const exampleCases = patientCases.length
  ? patientCases
  : [{ label: 'Carica caso fittizio', values: demoValues }]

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

function Result({ result, pending, error, titleRef, reset }) {
  const exceedsThreshold = result?.predictedClass === 1
  return (
    <aside className="result" data-ready={Boolean(result)} aria-labelledby="result-title">
      <div className="result-head">
        <span className="result-icon" key={Boolean(result)}><Icon name="pulse" size={24} /></span>
        <h2 id="result-title" ref={titleRef} tabIndex="-1">Esito della predizione</h2>
      </div>
      <div className="result-body" aria-live="polite" aria-busy={pending}>
        {error ? <p className="error">{error}</p> : pending ? (
          <p>Predizione in corso…</p>
        ) : result ? (
          <div className="result-value" data-exceeds={exceedsThreshold}>
            <strong>{exceedsThreshold ? 'Eosinofili previsti oltre soglia' : 'Eosinofili previsti entro soglia'}</strong>
            <p>{exceedsThreshold
              ? 'Il modello prevede almeno una visita con una conta di eosinofili sopra la soglia.'
              : 'Il modello prevede che la conta degli eosinofili resti entro la soglia in tutte le visite considerate.'}</p>
            <dl className="result-threshold">
              <dt>Soglia di riferimento</dt>
              <dd><b>0,8</b> × 10³ cellule/µL</dd>
            </dl>
          </div>
        ) : (
          <div className="result-value">
            <strong>In attesa dei dati</strong>
            <p>Completa la scheda basale per ottenere un esito dal modello.</p>
          </div>
        )}
      </div>
      <dl className="result-meta">
        {!result && <div><dt>Soglia di riferimento</dt><dd>0,8 × 10³ cellule/µL</dd></div>}
        <div><dt>Visite considerate</dt><dd>Da T0 a T4</dd></div>
        <div><dt>Modello</dt><dd>{result?.model ?? 'LinearSVC'}</dd></div>
      </dl>
      {result && (
        <div className="result-next" data-exceeds={exceedsThreshold}>
          <h3>{exceedsThreshold ? 'Rivalutare la somministrazione di dupilumab' : 'Valutazione del dupilumab'}</h3>
          <p>{exceedsThreshold
            ? 'Lo specialista valuta il superamento previsto della soglia insieme al quadro clinico prima di decidere sulla somministrazione.'
            : 'Lo specialista valuta l’indicazione al dupilumab in base al quadro clinico complessivo.'}</p>
        </div>
      )}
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
  const visibleFields = allFields.filter((field) => isFieldVisible(field, values))
  const totalFields = visibleFields.length
  const filledFields = visibleFields.filter(({ key }) => values[key]?.trim()).length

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
      setError('Predizione non disponibile. Verifica i dati e che il server DEEP sia attivo, poi riprova.')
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
          <div><h1>Scheda di valutazione</h1><p>{patientCases.length
            ? 'Carica un caso di esempio. Il target nel nome è l’esito osservato nel dataset.'
            : 'Prova il modello di predizione dell’eosinofilia del progetto DEEP. Usa solo dati fittizi.'}</p></div>
          <div className="intro-actions">
            {exampleCases.map(({ label, values: exampleValues }) => (
              <button key={label} type="button" className="secondary" disabled={pending} onClick={() => replaceValues({ ...exampleValues })}>
                <Icon name="sheet" size={17} /> {label}
              </button>
            ))}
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
                {section.groups.map((group, index) => (
                  <FieldGroup key={group.title} group={group} values={values} pending={pending} primary={index === 0}
                    update={(key, value) => replaceValues({ ...values, [key]: value })} />
                ))}
                {section.groups[0].fields.some(({ required }) => required) && <p className="required-note">* Campi obbligatori per la demo</p>}
              </div>
              <div className="actions">
                <div className="completion">
                  <span>{filledFields} di {totalFields} campi compilati</span>
                  <meter min="0" max={totalFields} value={filledFields} aria-label="Campi compilati" />
                </div>
                {step > 0 && <button type="button" className="secondary" disabled={pending} onClick={() => navigate(step - 1)}>Indietro</button>}
                <button type="submit" className="primary" disabled={pending}>
                  {pending ? 'Predizione in corso…' : lastStep ? 'Esegui predizione' : 'Continua'}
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

