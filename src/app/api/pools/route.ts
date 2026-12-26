import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isValidRvitmEmail } from '@/app/api/auth/route'
import { emitPoolEvent } from '@/lib/poolEvents'
import { resolveSessionUser } from '@/lib/session'
import { ensurePickupHubs } from '@/lib/hubs'
import { DESTINATION_RVITM, PICKUP_LOCATIONS } from '@/lib/locations'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const hubId = searchParams.get('hubId')
    const destinationId = searchParams.get('destinationId')
    const vehicleType = searchParams.get('vehicleType')
    const womenOnly = searchParams.get('womenOnly') === 'true'

    const where: Record<string, unknown> = {
      status: 'WAITING',
      expiresAt: { gt: new Date() }
    }
    if (hubId) where.hubId = hubId
    if (destinationId) where.destinationId = destinationId
    if (vehicleType) where.vehicleType = vehicleType
    if (womenOnly) where.womenOnly = true

    const pools = await prisma.pool.findMany({
      where,
      include: {
        hub: true,
        destination: true,
        lead: { select: { id: true, name: true, email: true, gender: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } }
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    })

    return NextResponse.json(
      { pools },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    )
  } catch {
    return NextResponse.json(
      { error: 'Active rides are temporarily unavailable. Check the database connection and try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { hubId, destinationId, vehicleType, womenOnly } = body

    if (!hubId || !destinationId || !vehicleType) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const sessionUser = await resolveSessionUser(req)
    if (!sessionUser) {
      return NextResponse.json({ error: 'Please log in to create or join a ride.' }, { status: 401 })
    }
    const userId = sessionUser.id
    if (!isValidRvitmEmail(sessionUser.email)) {
      return NextResponse.json(
        { error: 'Only verified RVITM students (e.g. usn.rvitm@rvei.edu.in) can create or join rides.' },
        { status: 403 }
      )
    }
    if (womenOnly && sessionUser.gender !== 'FEMALE') {
      return NextResponse.json(
        { error: 'Women-only rides are available only to female riders.' },
        { status: 403 }
      )
    }

    const resolvedHubId = (await ensurePickupHubs(hubId)) ?? hubId
    const selectedHub = PICKUP_LOCATIONS.find((location) => location.id === resolvedHubId)
    if (selectedHub) {
      await prisma.hub.upsert({
        where: { id: selectedHub.id },
        create: {
          id: selectedHub.id,
          name: selectedHub.name,
          type: selectedHub.type,
          lat: selectedHub.lat,
          lng: selectedHub.lng,
        },
        update: {
          name: selectedHub.name,
          type: selectedHub.type,
          lat: selectedHub.lat,
          lng: selectedHub.lng,
        },
      })
    } else {
      const existingHub = await prisma.hub.findUnique({ where: { id: resolvedHubId } })
      if (
        !existingHub || !Number.isFinite(existingHub.lat) || !Number.isFinite(existingHub.lng) ||
        existingHub.lat === 0 || existingHub.lng === 0 ||
        Math.abs(existingHub.lat) > 90 || Math.abs(existingHub.lng) > 180
      ) {
        return NextResponse.json({ error: 'Select a pickup hub with valid coordinates.' }, { status: 400 })
      }
    }
    let resolvedDestinationId = destinationId
    if (destinationId === DESTINATION_RVITM.id) {
      await prisma.destination.upsert({
        where: { id: DESTINATION_RVITM.id },
        create: {
          id: DESTINATION_RVITM.id,
          name: DESTINATION_RVITM.name,
          lat: DESTINATION_RVITM.lat,
          lng: DESTINATION_RVITM.lng,
        },
        update: {
          name: DESTINATION_RVITM.name,
          lat: DESTINATION_RVITM.lat,
          lng: DESTINATION_RVITM.lng,
        },
      })
    } else {
      const destination = await prisma.destination.findUnique({ where: { id: destinationId } })
      if (
        !destination || !Number.isFinite(destination.lat) || !Number.isFinite(destination.lng) ||
        destination.lat === 0 || destination.lng === 0 ||
        Math.abs(destination.lat) > 90 || Math.abs(destination.lng) > 180
      ) {
        return NextResponse.json({ error: 'Select a destination with valid coordinates.' }, { status: 400 })
      }
      resolvedDestinationId = destination.id
    }

    const maxSeats = vehicleType === 'AUTO' ? 3 : 4
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

    // Check for existing matching pool
    const existing = await prisma.pool.findFirst({
      where: {
        hubId: resolvedHubId,
        destinationId: resolvedDestinationId,
        vehicleType,
        womenOnly: womenOnly ?? false,
        status: 'WAITING',
        seatsAvailable: { gt: 0 },
        expiresAt: { gt: new Date() }
      },
      select: {
        id: true,
        seatsAvailable: true,
        leadId: true,
        members: { select: { userId: true } },
      },
      orderBy: { createdAt: 'asc' }
    })

    if (existing && existing.seatsAvailable > 0) {
      // Check if user already in this pool
      const alreadyIn = existing.members.some((member) => member.userId === userId)
      if (alreadyIn) {
        const pool = await prisma.pool.findUnique({
          where: { id: existing.id },
          include: {
            hub: true,
            destination: true,
            lead: { select: { id: true, name: true, email: true, gender: true } },
            members: {
              include: {
                user: {
                  select: { id: true, name: true, email: true, gender: true, defaultUpiId: true },
                },
              },
            },
          },
        })
        return NextResponse.json({ pool, joined: false, message: 'Already in this pool' })
      }
      
      // Join existing pool atomically
      await prisma.$transaction(async (tx) => {
        const seatReserved = await tx.pool.updateMany({
          where: {
            id: existing.id,
            status: 'WAITING',
            seatsAvailable: { gt: 0 },
            expiresAt: { gt: new Date() },
          },
          data: {
            seatsAvailable: { decrement: 1 },
            leadId: existing.leadId || userId,
          },
        })
        if (seatReserved.count !== 1) throw new Error('Pool full')
        await tx.poolMember.create({
          data: {
            pool: { connect: { id: existing.id } },
            user: { connect: { id: userId } },
          },
        })
      }, { maxWait: 10000, timeout: 15000 })
      const updatedPool = await prisma.pool.findUnique({
        where: { id: existing.id },
        include: {
          hub: true,
          destination: true,
          lead: { select: { id: true, name: true, email: true, gender: true } },
          members: {
            include: {
              user: {
                select: { id: true, name: true, email: true, gender: true, defaultUpiId: true },
              },
            },
          },
        },
      })
      emitPoolEvent(existing.id)
      return NextResponse.json({ pool: updatedPool, joined: true })
    }

    // Create new pool
    const pool = await prisma.pool.create({
      data: {
        hubId: resolvedHubId,
        destinationId: resolvedDestinationId,
        vehicleType,
        womenOnly: womenOnly ?? false,
        maxSeats,
        seatsAvailable: maxSeats - 1,
        leadId: userId,
        expiresAt,
        members: {
          create: {
            user: { connect: { id: userId } },
            status: 'JOINED',
          },
        },
      },
      include: {
        hub: true,
        destination: true,
        lead: { select: { id: true, name: true, email: true, gender: true } },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, gender: true, defaultUpiId: true },
            },
          },
        },
      },
    })

    emitPoolEvent(pool.id)
    return NextResponse.json({ pool, joined: true, created: true }, { status: 201 })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
