import { describe, expect, it } from 'vitest'
import type { Prisma } from '@prisma/client'
import { calculateFareShares, buildUpiDeepLink } from '../src/lib/fareSplitting'
import { haversineDistance } from '../src/lib/haversine'
import { reservePoolSeat } from '../src/lib/poolSeat'

describe('concurrent pool seat reservations', () => {
  it.each([
    ['AUTO', 3],
    ['CAB', 4],
  ] as const)('does not exceed the %s limit of %i seats', async (vehicleType, maxSeats) => {
    const pool = { id: `${vehicleType.toLowerCase()}-test`, status: 'WAITING', seatsAvailable: maxSeats }
    const tx = {
      pool: {
        updateMany: async ({ where, data }: {
          where: { id: string; status: string; seatsAvailable: { gt: number } }
          data: { seatsAvailable: { decrement: number } }
        }) => {
          if (
            where.id !== pool.id ||
            where.status !== pool.status ||
            pool.seatsAvailable <= where.seatsAvailable.gt
          ) {
            return { count: 0 }
          }
          pool.seatsAvailable -= data.seatsAvailable.decrement
          return { count: 1 }
        },
      },
    } as unknown as Pick<Prisma.TransactionClient, 'pool'>

    const results = await Promise.allSettled(
      Array.from({ length: maxSeats + 5 }, () => reservePoolSeat(tx, pool.id))
    )

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(maxSeats)
    expect(pool.seatsAvailable).toBe(0)
  })
})

describe('fare splits and UPI links', () => {
  const members = [{ userId: 'rider-1' }, { userId: 'rider-2' }, { userId: 'rider-3' }]
  const hub = { lat: 12.9, lng: 77.5 }
  const destination = { lat: 12.95, lng: 77.6 }

  it('creates equal UPI amounts and encoded deep links', () => {
    const shares = calculateFareShares(90, 'EQUAL', members, hub, destination)

    expect(Object.values(shares)).toEqual([30, 30, 30])
    expect(buildUpiDeepLink('lead+upi@okaxis', 'Ride Lead', shares['rider-1'], 'pool-123')).toBe(
      'upi://pay?pa=lead%2Bupi%40okaxis&pn=Ride%20Lead&am=30.00&cu=INR&tn=AutoSync_pool-123'
    )
  })

  it('creates distance-weighted proportional UPI amounts', () => {
    const shares = calculateFareShares(90, 'PROPORTIONAL', members, hub, destination)

    expect(shares).toEqual({ 'rider-1': 26.09, 'rider-2': 30, 'rider-3': 33.91 })
    expect(buildUpiDeepLink('lead@okaxis', 'Ride Lead', shares['rider-1'], 'pool-123')).toContain(
      '&am=26.09&cu=INR&'
    )
  })
})

describe('haversine distance', () => {
  it('returns zero for identical points and approximately 111.2 km per latitude degree', () => {
    expect(haversineDistance(12.9, 77.5, 12.9, 77.5)).toBe(0)
    expect(haversineDistance(0, 0, 1, 0)).toBeCloseTo(111194.9, 1)
    expect(haversineDistance(12.9, 77.5, 12.95, 77.6)).toBe(
      haversineDistance(12.95, 77.6, 12.9, 77.5)
    )
  })
})