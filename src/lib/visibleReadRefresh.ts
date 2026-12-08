// Read-only polling fallback. No subscription, notification, credentials or writes.
export interface ReadRefreshEnvironment {
  visible: () => boolean
  online: () => boolean
  listen: (handler: () => void) => () => void
  later: (handler: () => void, delay: number) => number
  cancel: (id: number) => void
}

export function createVisibleReadRefresh(read: () => Promise<unknown>, canRead: () => boolean, env: ReadRefreshEnvironment, interval = 60_000) {
  let disposed = false, running = false, deferred = false
  let queued: number | null = null, poll: number | null = null
  const request = () => {
    if (disposed) return
    if (!env.visible() || !env.online() || !canRead() || running) { deferred = true; return }
    if (queued !== null) return
    queued = env.later(() => { queued = null; void run() }, 250)
  }
  const run = async () => {
    if (disposed) return
    if (!env.visible() || !env.online() || !canRead() || running) { deferred = true; return }
    deferred = false; running = true
    try { await read() } catch { /* The page owns truthful error presentation. */ }
    finally { running = false; if (!disposed && deferred) request() }
  }
  const tick = () => {
    request()
    if (!disposed) poll = env.later(tick, interval)
  }
  const stopListening = env.listen(request)
  poll = env.later(tick, interval)
  return {
    request,
    resume: () => { if (deferred) request() },
    dispose: () => {
      disposed = true; stopListening()
      if (queued !== null) env.cancel(queued)
      if (poll !== null) env.cancel(poll)
    },
  }
}
