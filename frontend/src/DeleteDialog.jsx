import React, { useEffect, useRef } from 'react'
import { useLanguage } from './language'

export function DeleteDialog({ title, detail, onCancel, onDelete }) {
  const { t } = useLanguage()
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  return <dialog ref={ref} className="delete-dialog" aria-labelledby="delete-title" aria-describedby="delete-detail"
    onCancel={event => { event.preventDefault(); ref.current.close(); onCancel() }}>
    <h2 id="delete-title">{title}</h2>
    <p id="delete-detail">{detail}</p>
    <div>
      <button type="button" className="secondary" autoFocus onClick={() => { ref.current.close(); onCancel() }}>{t('Annulla')}</button>
      <button type="button" className="primary" onClick={() => { ref.current.close(); onDelete() }}>{t('Elimina')}</button>
    </div>
  </dialog>
}
