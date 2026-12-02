import { NextRequest } from 'next/server'
import { poolEvents, type PoolSyncEvent } from '@/lib/poolEvents'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder()
  let cleanup: (() => void) | null = null

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false

      const send = (eventName: string, data: unknown) => {
        if (closed) return
        try {
          const chunk = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
          controller.enqueue(encoder.encode(chunk))
        } catch {
          cleanup?.()
        }
      }

      const onPoolSync = (payload: PoolSyncEvent) => {
        send('pool-sync', payload)
      }

      const heartbeat = setInterval(() => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'))
        } catch {
          cleanup?.()
        }
      }, 20000)

      cleanup = () => {
        if (closed) return
        closed = true
        clearInterval(heartbeat)
        poolEvents.off('pool-sync', onPoolSync)
        try {
          controller.close()
        } catch {
          // Stream already closed
        }
      }

      poolEvents.on('pool-sync', onPoolSync)
      req.signal.addEventListener('abort', cleanup)

      // Initial connected event so clients know live sync is active
      send('connected', { ok: true, timestamp: Date.now() })
    },
    cancel() {
      cleanup?.()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
