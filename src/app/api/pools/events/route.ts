import { NextRequest } from 'next/server'
import { subscribePoolEvents, type PoolSyncEvent } from '@/lib/pool-events'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const filterPoolId = searchParams.get('poolId')
  const encoder = new TextEncoder()

  let cleanup: (() => void) | null = null

  const stream = new ReadableStream({
    start(controller) {
      let closed = false

      const safeEnqueue = (chunk: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(chunk))
        } catch {
          closed = true
        }
      }

      safeEnqueue(`event: connected\ndata: ${JSON.stringify({ ok: true, timestamp: Date.now() })}\n\n`)

      const unsubscribe = subscribePoolEvents((event: PoolSyncEvent) => {
        if (filterPoolId && event.poolId !== filterPoolId) return
        safeEnqueue(`event: pool-update\ndata: ${JSON.stringify(event)}\n\n`)
      })

      const heartbeat = setInterval(() => {
        safeEnqueue(`: keepalive ${Date.now()}\n\n`)
      }, 20000)

      cleanup = () => {
        if (closed) return
        closed = true
        clearInterval(heartbeat)
        unsubscribe()
        try {
          controller.close()
        } catch {}
      }

      req.signal.addEventListener('abort', () => {
        cleanup?.()
      })
    },
    cancel() {
      cleanup?.()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
