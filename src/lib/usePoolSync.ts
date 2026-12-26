'use client'

import { useEffect } from 'react'
import { createClient } from '@supabase/supabase-js'
import type { User } from '@/types'

const CHANNEL_NAME = 'autosync_pools_sync'

/**
 * Notify other same-origin tabs immediately when pool state changes.
 */
export function broadcastPoolChange(poolId?: string): void {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME)
    channel.postMessage({ type: 'POOL_UPDATED', poolId, timestamp: Date.now() })
    channel.close()
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

/**
 * Keeps pool data synchronized across devices in real time via SSE push events,
 * cross-tab BroadcastChannel, window focus/visibility refresh, and 3s fallback polling.
 */
export function usePoolSync(onSync: () => void, pollIntervalMs = 3000): void {
  useEffect(() => {
    onSync()

    const interval = setInterval(onSync, pollIntervalMs)

    let eventSource: EventSource | null = null
    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource('/api/pools/events')
        eventSource.addEventListener('pool-sync', () => {
          onSync()
        })
      } catch {
        // Fallback polling remains active
      }
    }

    let realtimeClient: ReturnType<typeof createClient> | null = null
    let realtimeChannel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (supabaseUrl && supabaseAnonKey) {
      try {
        realtimeClient = createClient(supabaseUrl, supabaseAnonKey)
        realtimeChannel = realtimeClient
          .channel('autosync-pool-changes')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'Pool' },
            () => onSync()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'PoolMember' },
            () => onSync()
          )
          .subscribe()
      } catch {
        // Existing SSE and polling remain active if Realtime cannot connect.
      }
    }

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME)
        channel.onmessage = () => {
          onSync()
        }
      } catch {
        // Ignore
      }
    }

    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        onSync()
      }
    }
    const handleFocus = () => {
      onSync()
    }

    document.addEventListener('visibilitychange', handleVisible)
    window.addEventListener('focus', handleFocus)

    return () => {
      clearInterval(interval)
      eventSource?.close()
      if (realtimeClient && realtimeChannel) {
        void realtimeClient.removeChannel(realtimeChannel)
      }
      channel?.close()
      document.removeEventListener('visibilitychange', handleVisible)
      window.removeEventListener('focus', handleFocus)
    }
  }, [onSync, pollIntervalMs])
}

/**
 * Hydrate user from localStorage for instant render and verify against /api/auth
 * so user.id always matches the central database session.
 */
export async function syncSessionUser(
  onUser: (user: User) => void,
  onUnauthenticated: () => void
): Promise<void> {
  const userStr = localStorage.getItem('autosync_user')
  if (userStr) {
    try {
      const parsed = JSON.parse(userStr)
      if (parsed?.id) {
        onUser(parsed)
      }
    } catch {
      localStorage.removeItem('autosync_user')
    }
  }

  try {
    const res = await fetch('/api/auth', { cache: 'no-store' })
    if (res.status === 401 && !localStorage.getItem('autosync_user')) {
      localStorage.removeItem('autosync_token')
      onUnauthenticated()
      return
    }
    if (res.ok) {
      const data = await res.json()
      if (data?.authenticated && data?.user?.id) {
        localStorage.setItem('autosync_user', JSON.stringify(data.user))
        onUser(data.user)
        return
      }
    }
  } catch {
    // Network blip: fall back to cached localStorage user if available
  }

  if (!userStr) {
    onUnauthenticated()
  }
}
