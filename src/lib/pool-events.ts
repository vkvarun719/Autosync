import { EventEmitter } from 'events'

export interface PoolSyncEvent {
  type: 'pool-created' | 'pool-joined' | 'pool-updated' | 'status-updated' | 'fare-settled' | 'payment-updated'
  poolId: string
  timestamp: number
}

const globalForPoolEvents = globalThis as unknown as {
  poolEventBus: EventEmitter | undefined
}

const poolEventBus = globalForPoolEvents.poolEventBus ?? new EventEmitter()
poolEventBus.setMaxListeners(200)

if (process.env.NODE_ENV !== 'production') {
  globalForPoolEvents.poolEventBus = poolEventBus
}

export function emitPoolEvent(event: PoolSyncEvent): void {
  poolEventBus.emit('pool-update', event)
}

export function subscribePoolEvents(listener: (event: PoolSyncEvent) => void): () => void {
  poolEventBus.on('pool-update', listener)
  return () => {
    poolEventBus.off('pool-update', listener)
  }
}
