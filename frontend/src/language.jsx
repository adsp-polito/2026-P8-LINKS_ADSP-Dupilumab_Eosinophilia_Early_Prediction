import React, { createContext, useContext, useEffect, useState } from 'react'
import english from './en.json'

const Language = createContext(null)

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem('deep.language') === 'en' ? 'en' : 'it' }
    catch { return 'it' }
  })
  const en = language === 'en'
  const t = text => en ? english[text] ?? text : text
  const locale = en ? 'en-GB' : 'it-IT'
  const numberFormat = new Intl.NumberFormat(locale)
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const formatDate = date => dateFormat.format(new Date(date + 'T12:00:00'))

  useEffect(() => {
    document.documentElement.lang = language
    document.title = 'DEEP | ' + t('Scheda di valutazione')
    try { localStorage.setItem('deep.language', language) }
    catch { /* The preference still works for this session. */ }
  }, [language])

  return <Language.Provider value={{ en, t, locale, numberFormat, formatDate, setLanguage }}>
    {children}
  </Language.Provider>
}

export function useLanguage() {
  return useContext(Language)
}
