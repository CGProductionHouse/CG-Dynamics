import { useEffect, useEffectEvent, useRef } from 'react'
import { createVisibleReadRefresh } from '../lib/visibleReadRefresh'

// One bounded in-flight read while visible/online; a deferred read resumes after
// an editor/save closes. Scope changes dispose all old listeners and timers.
export function useVisibleReadRefresh(read: () => Promise<unknown>, scope: string | undefined, blocked = false) {
  const readEvent = useEffectEvent(read)
  const canRead = useEffectEvent(() => !blocked)
  const loop = useRef<ReturnType<typeof createVisibleReadRefresh> | null>(null)
  useEffect(() => {
    if (!scope) return
    const current = createVisibleReadRefresh(() => readEvent(), () => canRead(), {
      visible: () => document.visibilityState === 'visible',
      online: () => navigator.onLine !== false,
      listen: handler => {
        window.addEventListener('focus', handler)
        window.addEventListener('online', handler)
        document.addEventListener('visibilitychange', handler)
        return () => {
          window.removeEventListener('focus', handler)
          window.removeEventListener('online', handler)
          document.removeEventListener('visibilitychange', handler)
        }
      },
      later: (handler, delay) => window.setTimeout(handler, delay),
      cancel: id => window.clearTimeout(id),
    })
    loop.current = current
    return () => { current.dispose(); if (loop.current === current) loop.current = null }
  }, [scope])
  useEffect(() => { if (!blocked) loop.current?.resume() }, [blocked])
}
