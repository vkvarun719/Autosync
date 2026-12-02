import { EventEmitter } from 'events'

export interface PoolSyncEvent {
  type: 'POOL_UPDATED'
  poolId?: string
  timestamp: number
}

const globalForPoolEvents = globalThis as unknown as {
  poolEventEmitter?: EventEmitter
}

function getPoolEventEmitter(): EventEmitter {
  if (!globalForPoolEvents.poolEventEmitter) {
    const emitter = new EventEmitter()
    emitter.setMaxListeners(200)
    globalForPoolEvents.poolEventEmitter = emitter
  }
  return globalForPoolEvents.poolEventEmitter
}

export const poolEvents = getPoolEventEmitter()

export function emitPoolEvent(poolId?: string): void {
  const payload: PoolSyncEvent = {
    type: 'POOL_UPDATED',
    poolId,
    timestamp: Date.now(),
  }
  poolEvents.emit('pool-sync', payload)
}
