import { haversineDistance } from './haversine'

export interface FareSplitMember {
  userId: string
}

export interface FareSplitPoint {
  lat: number
  lng: number
}

export function calculateFareShares(
  totalFare: number,
  splitType: string,
  members: FareSplitMember[],
  hub: FareSplitPoint,
  destination: FareSplitPoint
): Record<string, number> {
  const shares: Record<string, number> = {}
  const memberCount = members.length

  if (splitType === 'EQUAL') {
    const share = Math.round((totalFare / memberCount) * 100) / 100
    members.forEach((member) => {
      shares[member.userId] = share
    })
    return shares
  }

  const totalDist = members.reduce((sum, _, idx) => {
    const base = haversineDistance(hub.lat, hub.lng, destination.lat, destination.lng)
    const stopMultiplier = 1 + idx * 0.15
    return sum + base * stopMultiplier
  }, 0)

  members.forEach((member, idx) => {
    const base = haversineDistance(hub.lat, hub.lng, destination.lat, destination.lng)
    const stopMultiplier = 1 + idx * 0.15
    shares[member.userId] = Math.round(((totalFare * (base * stopMultiplier)) / totalDist) * 100) / 100
  })

  return shares
}

export function buildUpiDeepLink(
  leadUpi: string,
  leadName: string,
  share: number,
  poolId: string
): string {
  return `upi://pay?pa=${encodeURIComponent(leadUpi)}&pn=${encodeURIComponent(leadName)}&am=${share.toFixed(2)}&cu=INR&tn=AutoSync_${poolId}`
}