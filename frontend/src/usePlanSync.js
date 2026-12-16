import { useEffect, useState } from 'react'

export function usePlanSync(url, onData, isValid = Array.isArray) {
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    let busy = false
    async function refresh() {
      if (busy) return
      busy = true
      try {
        const response = await fetch(url, {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        })
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (!isValid(data)) throw new Error()
        if (controller.signal.aborted) return
        onData(data)
        setOffline(false)
      } catch {
        if (!controller.signal.aborted) setOffline(true)
      } finally {
        busy = false
      }
    }
    refresh()
    const timer = setInterval(refresh, 3000)
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [url, onData, isValid])

  return offline
}
