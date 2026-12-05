import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isWithinRadius, haversineDistance } from '@/lib/haversine'
import { isValidRvitmEmail } from '@/app/api/auth/route'
import { emitPoolEvent } from '@/lib/poolEvents'
import { resolveSessionUser } from '@/lib/session'
import { ensurePickupHubs } from '@/lib/hubs'

export const dynamic = 'force-dynamic'

/**
 * Geospatial Clustering & Priority Queue Matching Engine
 * Commuter selects Pickup Hub, Destination, Vehicle Type (AUTO or CAB), and optional Women-Only Pool filter.
 * Haversine clustering utility (300m radius) + groups riders heading in the same direction within a 10-minute window,
 * prioritizing the longest-waiting riders first.
 * Strict RTO Capacity Guardrails: AUTO = max 3 passengers, CAB = max 4 passengers. Prevent overbooking.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      hubId,
      hubName,
      hubLat,
      hubLng,
      hubType,
      destinationId,
      destinationName,
      destinationLat,
      destinationLng,
      vehicleType,
      womenOnly
    } = body

    if (
      typeof hubId !== 'string' ||
      !hubId ||
      typeof destinationId !== 'string' ||
      !destinationId ||
      typeof vehicleType !== 'string' ||
      !vehicleType
    ) {
      return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 })
    }
    if (womenOnly !== undefined && typeof womenOnly !== 'boolean') {
      return NextResponse.json({ error: 'Women-only ride selection must be a boolean' }, { status: 400 })
    }
    const womenOnlyRide = womenOnly === true

    const sessionUser = await resolveSessionUser(req)
    if (!sessionUser) {
      return NextResponse.json({ error: 'Please log in to create or join a ride.' }, { status: 401 })
    }

    // Load the current database profile so matching and safety checks use its saved gender.
    const user = await prisma.user.findUnique({ where: { id: sessionUser.id } })
    if (!user) {
      return NextResponse.json(
        { error: 'Your account could not be found. Please sign in again.' },
        { status: 401 }
      )
    }
    const userId = user.id

    if (!isValidRvitmEmail(user.email)) {
      return NextResponse.json(
        { error: 'Only verified RVITM students (e.g. usn.rvitm@rvei.edu.in) can match or join rides.' },
        { status: 403 }
      )
    }

    if (womenOnlyRide && user.gender !== 'FEMALE') {
      return NextResponse.json({ error: 'Women-only pool is restricted to female riders' }, { status: 403 })
    }

    const resolvedHubId = (await ensurePickupHubs(hubId)) ?? hubId
    let targetHub = await prisma.hub.findUnique({ where: { id: resolvedHubId } })
    if (!targetHub) {
      if (
        typeof hubName !== 'string' ||
        typeof hubLat !== 'number' ||
        !Number.isFinite(hubLat) ||
        typeof hubLng !== 'number' ||
        !Number.isFinite(hubLng) ||
        typeof hubType !== 'string'
      ) {
        return NextResponse.json({ error: 'Pickup stop details are invalid.' }, { status: 400 })
      }
      targetHub = await prisma.hub.upsert({
        where: { id: resolvedHubId },
        create: {
          id: resolvedHubId,
          name: hubName,
          lat: hubLat,
          lng: hubLng,
          type: hubType
        },
        update: {
          name: hubName,
          lat: hubLat,
          lng: hubLng,
          type: hubType
        }
      })
    }

    let targetDest = await prisma.destination.findUnique({ where: { id: destinationId } })
    if (!targetDest) {
      if (
        typeof destinationName !== 'string' ||
        typeof destinationLat !== 'number' ||
        !Number.isFinite(destinationLat) ||
        typeof destinationLng !== 'number' ||
        !Number.isFinite(destinationLng)
      ) {
        return NextResponse.json({ error: 'Destination details are invalid.' }, { status: 400 })
      }
      targetDest = await prisma.destination.upsert({
        where: { id: destinationId },
        create: {
          id: destinationId,
          name: destinationName,
          lat: destinationLat,
          lng: destinationLng
        },
        update: {
          name: destinationName,
          lat: destinationLat,
          lng: destinationLng
        }
      })
    }

    const maxSeats = vehicleType === 'AUTO' ? 3 : 4
    const now = new Date()

    // 2. Fetch all active waiting pools with the matching vehicle type
    const potentialPools = await prisma.pool.findMany({
      where: {
        vehicleType,
        status: 'WAITING',
        expiresAt: { gt: now },
        seatsAvailable: { gt: 0 },
        womenOnly: womenOnlyRide
      },
      include: {
        hub: true,
        destination: true,
        lead: true,
        members: {
          include: {
            user: true
          }
        }
      },
      // Priority Queue: longest-waiting pools first
      orderBy: {
        createdAt: 'asc'
      }
    })

    // 3. Filter using Haversine 300m radius geospatial clustering
    const matchingPool = potentialPools.find(pool => {
      // Must not already be in this pool
      const alreadyMember = pool.members.some(m => m.userId === userId)
      if (alreadyMember) return false

      // Check pickup hub proximity (within 300m)
      const hubDistance = haversineDistance(
        targetHub.lat,
        targetHub.lng,
        pool.hub.lat,
        pool.hub.lng
      )

      if (hubDistance > 300) return false

      // Check destination proximity (within 1000m or same destination)
      const destDistance = haversineDistance(
        targetDest.lat,
        targetDest.lng,
        pool.destination.lat,
        pool.destination.lng
      )

      if (destDistance > 1000) return false

      // Check Women-Only compatibility
      if (pool.womenOnly !== womenOnlyRide) return false

      // RTO capacity check
      if (pool.members.length >= pool.maxSeats) return false

      return true
    })

    if (matchingPool) {
      // Join this matched pool atomically with transaction to prevent overbooking
      const updatedPool = await prisma.$transaction(async (tx) => {
        const freshPool = await tx.pool.findUnique({
          where: { id: matchingPool.id },
          include: { members: true }
        })

        if (
          !freshPool ||
          freshPool.womenOnly !== womenOnlyRide ||
          freshPool.seatsAvailable <= 0 ||
          freshPool.members.length >= freshPool.maxSeats
        ) {
          throw new Error('Seat was just taken, retry')
        }
        if (freshPool.members.some((member) => member.userId === userId)) {
          throw new Error('Already in pool')
        }
        const memberUser = await tx.user.findUnique({ where: { id: userId }, select: { id: true } })
        if (!memberUser) throw new Error('User not found')

        await tx.pool.update({
          where: { id: matchingPool.id },
          data: {
            seatsAvailable: { decrement: 1 }
          }
        })

        await tx.poolMember.create({
          data: {
            pool: { connect: { id: freshPool.id } },
            user: { connect: { id: memberUser.id } },
            status: 'JOINED'
          }
        })

        return tx.pool.findUnique({
          where: { id: matchingPool.id },
          include: {
            hub: true,
            destination: true,
            lead: true,
            members: { include: { user: true } }
          }
        })
      })

      emitPoolEvent(matchingPool.id)
      return NextResponse.json({
        matched: true,
        isNew: false,
        pool: updatedPool,
        message: 'Successfully matched with an existing pool!'
      })
    }

    // 4. No matching pool found -> Create a new pool
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minute matching window

    const newPool = await prisma.$transaction(async (tx) => {
      const memberUser = await tx.user.findUnique({ where: { id: userId }, select: { id: true } })
      if (!memberUser) throw new Error('User not found')
      const created = await tx.pool.create({
        data: {
          hubId: resolvedHubId,
          destinationId,
          vehicleType,
          womenOnly: womenOnlyRide,
          maxSeats,
          seatsAvailable: maxSeats - 1,
          leadId: userId,
          expiresAt,
          status: 'WAITING'
        }
      })

      await tx.poolMember.create({
        data: {
          pool: { connect: { id: created.id } },
          user: { connect: { id: memberUser.id } },
          status: 'JOINED'
        }
      })

      return tx.pool.findUnique({
        where: { id: created.id },
        include: {
          hub: true,
          destination: true,
          lead: true,
          members: { include: { user: true } }
        }
      })
    })

    emitPoolEvent(newPool?.id)
    return NextResponse.json({
      matched: true,
      isNew: true,
      pool: newPool,
      message: 'Created new pool and waiting for co-riders.'
    })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
