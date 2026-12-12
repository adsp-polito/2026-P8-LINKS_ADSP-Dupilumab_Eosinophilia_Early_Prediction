export async function predict(baseline) {
  const started = performance.now()
  const elapsed = () => Math.round(performance.now() - started)
  console.info('[DEEP] Invio della richiesta di predizione')
  let response
  try {
    response = await fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(baseline),
      cache: 'no-store',
    })
  } catch (error) {
    console.warn(`[DEEP] Connessione al backend fallita dopo ${elapsed()} ms`)
    throw error
  }
  console.info(`[DEEP] Risposta HTTP ${response.status} ricevuta in ${elapsed()} ms`)
  if (!response.ok) {
    throw new Error('Predizione non disponibile.')
  }
  const result = await response.json()
  if (![0, 1].includes(result.predictedClass) || typeof result.model !== 'string') {
    throw new Error('Esito della predizione non valido.')
  }
  return result
}

export async function predictTemporal(request, signal) {
  const response = await fetch('/api/predict/temporal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: request,
    signal,
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Previsione temporale non disponibile.')
  return response.json()
}

