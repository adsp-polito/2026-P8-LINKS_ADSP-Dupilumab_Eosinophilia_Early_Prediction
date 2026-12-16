async function post(url, body, signal) {
  const started = performance.now()
  const elapsed = () => Math.round(performance.now() - started)
  console.info('[DEEP] Invio della richiesta di predizione')
  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal,
      cache: 'no-store',
    })
  } catch (error) {
    if (!signal?.aborted) console.warn(`[DEEP] Connessione al backend fallita dopo ${elapsed()} ms`)
    throw error
  }
  console.info(`[DEEP] Risposta HTTP ${response.status} ricevuta in ${elapsed()} ms`)
  if (!response.ok) {
    throw new Error('Predizione non disponibile.')
  }
  return response.json()
}

export async function predict(baseline, signal) {
  const result = await post('/api/predict', JSON.stringify(baseline), signal)
  if (![0, 1].includes(result.predictedClass) || typeof result.model !== 'string' ||
      result.target?.name !== 'TARGET' || result.target.months !== 6 ||
      result.target.lastVisit !== 3 || result.target.threshold !== 0.5) {
    throw new Error('Esito della predizione non valido.')
  }
  return result
}

export function predictTemporal(request, signal) {
  return post('/api/predict/temporal', request, signal)
}

