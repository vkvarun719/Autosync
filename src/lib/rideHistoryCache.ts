import type { Pool, RideHistoryEntry } from '@/types'

function cacheKey(userId: string): string {
  return `autosync_ride_history:${userId}`
}

function isRideHistoryEntry(value: unknown): value is RideHistoryEntry {
  if (!value || typeof value !== 'object') return false
  const ride = value as Partial<RideHistoryEntry>
  const isLocation = (location: unknown): location is { id: string; name: string } =>
    Boolean(
      location &&
      typeof location === 'object' &&
      typeof (location as { id?: unknown }).id === 'string' &&
      typeof (location as { name?: unknown }).name === 'string'
    )
  const isMember = (member: unknown): boolean => {
    if (!member || typeof member !== 'object') return false
    const item = member as Partial<RideHistoryEntry['members'][number]>
    return (
      typeof item.id === 'string' &&
      typeof item.userId === 'string' &&
      typeof item.status === 'string' &&
      typeof item.joinedAt === 'string' &&
      (item.shareAmt === null || typeof item.shareAmt === 'number') &&
      Boolean(item.user && typeof item.user.id === 'string' && typeof item.user.name === 'string')
    )
  }

  return (
    typeof ride.id === 'string' &&
    typeof ride.status === 'string' &&
    typeof ride.createdAt === 'string' &&
    Number.isFinite(new Date(ride.createdAt).getTime()) &&
    typeof ride.expiresAt === 'string' &&
    Number.isFinite(new Date(ride.expiresAt).getTime()) &&
    (ride.vehicleType === 'AUTO' || ride.vehicleType === 'CAB') &&
    typeof ride.maxSeats === 'number' &&
    (ride.totalFare === null || typeof ride.totalFare === 'number') &&
    (ride.splitType === null || typeof ride.splitType === 'string') &&
    (ride.leadId === null || typeof ride.leadId === 'string') &&
    Array.isArray(ride.members) &&
    ride.members.every(isMember) &&
    isLocation(ride.hub) &&
    isLocation(ride.destination)
  )
}

export function readCachedRideHistory(userId: string): RideHistoryEntry[] {
  if (!userId || typeof window === 'undefined') return []
  try {
    const stored = window.localStorage.getItem(cacheKey(userId))
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) {
      console.error('Ignoring invalid local ride-history cache format.')
      return []
    }
    return parsed.filter(isRideHistoryEntry)
  } catch (error) {
    console.error('Could not read local ride-history cache:', error)
    return []
  }
}

export function mergeRideHistory(
  serverRides: RideHistoryEntry[],
  cachedRides: RideHistoryEntry[]
): RideHistoryEntry[] {
  const byId = new Map<string, RideHistoryEntry>()
  for (const ride of cachedRides) byId.set(ride.id, ride)
  for (const ride of serverRides) byId.set(ride.id, ride)
  return [...byId.values()].sort(
    (first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
  )
}

function toHistoryEntry(pool: Pool): RideHistoryEntry {
  return {
    id: pool.id,
    status: pool.status,
    vehicleType: pool.vehicleType,
    totalFare: pool.totalFare ?? null,
    splitType: pool.splitType ?? null,
    maxSeats: pool.maxSeats,
    leadId: pool.leadId ?? null,
    createdAt: pool.createdAt,
    expiresAt: pool.expiresAt,
    hub: { id: pool.hub.id, name: pool.hub.name },
    destination: { id: pool.destination.id, name: pool.destination.name },
    members: pool.members.map((member) => ({
      id: member.id,
      userId: member.userId,
      status: member.status,
      shareAmt: member.shareAmt ?? null,
      joinedAt: member.joinedAt,
      user: { id: member.user.id, name: member.user.name },
    })),
  }
}

export function cachePoolForUser(userId: string, pool: Pool): void {
  if (!userId || typeof window === 'undefined') return
  try {
    const existing = readCachedRideHistory(userId)
    const merged = mergeRideHistory([toHistoryEntry(pool)], existing)
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(merged))
  } catch (error) {
    console.error('Could not save ride to local history cache:', error)
  }
}

export function cacheHistoryEntries(userId: string, rides: RideHistoryEntry[]): void {
  if (!userId || typeof window === 'undefined') return
  try {
    const merged = mergeRideHistory(rides, readCachedRideHistory(userId))
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(merged))
  } catch (error) {
    console.error('Could not update local ride-history cache:', error)
  }
}

export function cacheRidesForUser(userId: string, pools: Pool[]): void {
  if (!userId || typeof window === 'undefined') return
  for (const pool of pools) cachePoolForUser(userId, pool)
}
