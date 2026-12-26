import { EventEmitter } from 'events'

export interface PoolSyncEvent {
  type: 'POOL_UPDATED'
  poolId?: string
  timestamp: number
}

export interface PoolDomainEvent {
  type: 'pool-created' | 'pool-joined' | 'pool-updated' | 'status-updated' | 'fare-settled' | 'payment-updated'
  poolId: string
  timestamp: number
}

const globalForPoolEvents = globalThis as unknown as {
  poolEventEmitter?: EventEmitter
  poolEventBus?: EventEmitter
}

export const poolEvents = globalForPoolEvents.poolEventEmitter ?? globalForPoolEvents.poolEventBus ?? new EventEmitter()
poolEvents.setMaxListeners(200)
globalForPoolEvents.poolEventEmitter = poolEvents
globalForPoolEvents.poolEventBus = poolEvents

export function emitPoolEvent(event: PoolDomainEvent): void
export function emitPoolEvent(poolId?: string): void
export function emitPoolEvent(eventOrPoolId?: PoolDomainEvent | string): void {
  if (typeof eventOrPoolId === 'object' && eventOrPoolId !== null) {
    poolEvents.emit('pool-update', eventOrPoolId)
    return
  }

  const payload: PoolSyncEvent = {
    type: 'POOL_UPDATED',
    poolId: typeof eventOrPoolId === 'string' ? eventOrPoolId : undefined,
    timestamp: Date.now(),
  }
  poolEvents.emit('pool-sync', payload)
}

export function subscribePoolEvents(listener: (event: PoolDomainEvent) => void): () => void {
  poolEvents.on('pool-update', listener)
  return () => poolEvents.off('pool-update', listener)
}
