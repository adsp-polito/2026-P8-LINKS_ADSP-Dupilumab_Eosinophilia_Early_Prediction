import { useEffect, useRef, useState } from 'react'
import { temporalInput } from './fields'
import { predictTemporal } from './prediction'

export function useForecast(result, values, visits) {
  const cache = useRef(new WeakMap())
  const [temporal, setTemporal] = useState({ status: 'loading' })
  const [temporalAttempt, setTemporalAttempt] = useState(0)
  const temporalRequest = result && JSON.stringify(temporalInput(values, visits))
  function publish(data) {
    cache.current.set(result, { request: temporalRequest, data })
    setTemporal({ status: 'ready', data, result, request: temporalRequest })
  }
  const continuation = useRef(null)
  async function extendForecast() {
    if (continuation.current || temporal.status !== 'ready' || temporal.data?.mode === 'reduced') return
    const controller = new AbortController()
    continuation.current = controller
    const { forecast } = temporal.data
    // The recursive predictor uses only the last three levels, their dates and current covariates.
    // Keep simulated points separate from the patient's recorded visits.
    const request = {
      baseline: temporalInput(values, visits).baseline,
      visits: forecast.slice(-3).map(({ month, value }) => ({ month, eosinophils: value })),
    }
    setTemporal({ ...temporal, extending: true, extensionError: false })
    try {
      const next = await predictTemporal(JSON.stringify(request), controller.signal)
      if (next.mode === 'reduced' || next.forecast[0].month <= forecast.at(-1).month) throw new Error('Invalid forecast')
      if (!controller.signal.aborted) publish({ ...next, forecast: [...forecast, ...next.forecast] })
    } catch {
      if (!controller.signal.aborted) setTemporal({ ...temporal, extensionError: true })
    } finally {
      if (continuation.current === controller) continuation.current = null
    }
  }
  useEffect(() => {
    if (!temporalRequest) return
    const controller = new AbortController()
    const saved = cache.current.get(result)
    if (saved?.request === temporalRequest) {
      setTemporal({ status: 'ready', data: saved.data, result, request: temporalRequest })
    } else {
      setTemporal({ status: 'loading' })
      predictTemporal(temporalRequest, controller.signal).then(
        data => { if (!controller.signal.aborted) publish(data) },
        () => { if (!controller.signal.aborted) setTemporal({ status: 'error', result, request: temporalRequest }) },
      )
    }
    return () => {
      controller.abort()
      continuation.current?.abort()
      continuation.current = null
    }
  }, [result, temporalRequest, temporalAttempt])
  return {
    temporal: temporal.result === result && temporal.request === temporalRequest ? temporal : { status: 'loading' },
    extend: extendForecast,
    retry: () => setTemporalAttempt(attempt => attempt + 1),
  }
}
