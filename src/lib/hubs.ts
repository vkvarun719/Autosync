import { prisma } from '@/lib/prisma'
import { LocationPoint, PICKUP_LOCATIONS } from '@/lib/locations'

function normalizeHubReference(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function getPickupLocation(reference: string): LocationPoint | undefined {
  const normalizedReference = normalizeHubReference(reference)

  return PICKUP_LOCATIONS.find((location) => {
    const nameSlug = location.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    return [location.id, location.name, nameSlug].some(
      (alias) => normalizeHubReference(alias) === normalizedReference
    )
  })
}

export async function ensurePickupHubs(
  hubReference?: string,
  ensureAll = false
): Promise<string | undefined> {
  const requestedLocation = hubReference ? getPickupLocation(hubReference) : undefined
  const locationsToUpsert = new Map<string, LocationPoint>()

  if (ensureAll) {
    const existingHubs = await prisma.hub.findMany({
      where: { id: { in: PICKUP_LOCATIONS.map((location) => location.id) } },
      select: { id: true },
    })
    const existingIds = new Set(existingHubs.map((hub) => hub.id))
    for (const location of PICKUP_LOCATIONS) {
      if (!existingIds.has(location.id)) locationsToUpsert.set(location.id, location)
    }
  } else {
    const hubCount = await prisma.hub.count()
    if (hubCount === 0) {
      for (const location of PICKUP_LOCATIONS) {
        locationsToUpsert.set(location.id, location)
      }
    }
  }

  if (requestedLocation) {
    locationsToUpsert.set(requestedLocation.id, requestedLocation)
  }

  await Promise.all(
    [...locationsToUpsert.values()].map((location) =>
      prisma.hub.upsert({
        where: { id: location.id },
        create: {
          id: location.id,
          name: location.name,
          type: location.type,
          lat: location.lat,
          lng: location.lng,
        },
        update: {
          name: location.name,
          type: location.type,
          lat: location.lat,
          lng: location.lng,
        },
      })
    )
  )

  return requestedLocation?.id ?? hubReference
}
