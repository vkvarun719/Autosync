const SYNC_CHANNEL = 'autosync_pools_sync'

/**
 * Notify other open browser tabs immediately when a ride pool changes.
 */
export function broadcastPoolsUpdated(): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL)
    channel.postMessage({ type: 'POOLS_UPDATED', at: Date.now() })
    channel.close()
  } catch {
    // Ignore environments blocking BroadcastChannel
  }
}

/**
 * Subscribe to real-time SSE pool events, cross-tab BroadcastChannel updates,
 * visibility/focus refreshes, and background no-store polling.
 */
export function subscribeLiveSync(
  onRefresh: () => void,
  intervalMs: number = 2500,
  poolId?: string
): () => void {
  if (typeof window === 'undefined') return () => {}

  let channel: BroadcastChannel | null = null
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL)
      channel.onmessage = () => onRefresh()
    } catch {
      channel = null
    }
  }

  let eventSource: EventSource | null = null
  if (typeof EventSource !== 'undefined') {
    try {
      const url = poolId
        ? `/api/pools/events?poolId=${encodeURIComponent(poolId)}`
        : '/api/pools/events'
      eventSource = new EventSource(url)
      eventSource.addEventListener('pool-update', () => {
        onRefresh()
      })
    } catch {
      eventSource = null
    }
  }

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      onRefresh()
    }
  }

  const handleFocus = () => {
    onRefresh()
  }

  document.addEventListener('visibilitychange', handleVisibility)
  window.addEventListener('focus', handleFocus)

  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      onRefresh()
    }
  }, intervalMs)

  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', handleVisibility)
    window.removeEventListener('focus', handleFocus)
    if (channel) {
      channel.close()
    }
    if (eventSource) {
      eventSource.close()
    }
  }
}
