import React from 'react'
import { useLanguage } from './language'
import { isFieldVisible } from './fields'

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

export function FieldGroup({ group, values, update, pending, primary }) {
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
        <small>{filled}/{fields.length}</small>
      </summary>
      {controls}
    </details>
  )
}
