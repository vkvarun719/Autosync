import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isValidRvitmEmail } from '@/app/api/auth/route'
import { emitPoolEvent } from '@/lib/pool-events'
import { resolveActiveUser } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
}

export async function GET(req: NextRequest) {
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
      lead: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } }
        }
      }
    },
    orderBy: { createdAt: 'asc' }
  })

  return NextResponse.json({ pools }, { headers: NO_CACHE_HEADERS })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { hubId, destinationId, vehicleType, womenOnly, userId } = body

    if (!hubId || !destinationId || !vehicleType) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Restrict ride sharing to verified RVITM students
    const user = await resolveActiveUser(req, userId)
    if (!user) {
      return NextResponse.json(
        { error: 'Session expired. Please log in again.' },
        { status: 401, headers: NO_CACHE_HEADERS }
      )
    }
    if (!isValidRvitmEmail(user.email)) {
      return NextResponse.json(
        { error: 'Only verified RVITM students (e.g. usn.rvitm@rvei.edu.in) can create or join rides.' },
        { status: 403 }
      )
    }
    const resolvedUserId = user.id

    const [hub, destination] = await Promise.all([
      prisma.hub.findUnique({ where: { id: hubId }, select: { id: true } }),
      prisma.destination.findUnique({ where: { id: destinationId }, select: { id: true } }),
    ])
    if (!hub || !destination) {
      return NextResponse.json({ error: 'Hub or Destination not found' }, { status: 404 })
    }

    const maxSeats = vehicleType === 'AUTO' ? 3 : 4
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

    // Check for existing matching pool
    const existing = await prisma.pool.findFirst({
      where: {
        hubId,
        destinationId,
        vehicleType,
        womenOnly: womenOnly ?? false,
        status: 'WAITING',
        seatsAvailable: { gt: 0 },
        expiresAt: { gt: new Date() }
      },
      include: {
        hub: true, destination: true,
        lead: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } },
        members: { include: { user: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } } } }
      },
      orderBy: { createdAt: 'asc' }
    })

    if (existing && existing.seatsAvailable > 0) {
      // Check if user already in this pool
      const alreadyIn = existing.members.find(m => m.userId === resolvedUserId)
      if (alreadyIn) return NextResponse.json({ pool: existing, joined: false, message: 'Already in this pool' }, { headers: NO_CACHE_HEADERS })
      
      // Join existing pool atomically
      const updated = await prisma.$transaction(async (tx) => {
        const pool = await tx.pool.findUnique({ where: { id: existing.id } })
        if (!pool || pool.seatsAvailable <= 0) throw new Error('Pool full')
        await tx.pool.update({ where: { id: existing.id }, data: { seatsAvailable: { decrement: 1 }, leadId: pool.leadId || resolvedUserId } })
        await tx.poolMember.create({ data: { poolId: existing.id, userId: resolvedUserId } })
        return tx.pool.findUnique({
          where: { id: existing.id },
          include: {
            hub: true, destination: true,
            lead: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } },
            members: { include: { user: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } } } }
          }
        })
      })
      if (updated) {
        emitPoolEvent({ type: 'pool-joined', poolId: updated.id, timestamp: Date.now() })
      }
      return NextResponse.json({ pool: updated, joined: true }, { headers: NO_CACHE_HEADERS })
    }

    // Create new pool
    const pool = await prisma.$transaction(async (tx) => {
      const newPool = await tx.pool.create({
        data: { hubId, destinationId, vehicleType, womenOnly: womenOnly ?? false, maxSeats, seatsAvailable: maxSeats - 1, leadId: resolvedUserId, expiresAt }
      })
      await tx.poolMember.create({ data: { poolId: newPool.id, userId: resolvedUserId } })
      return tx.pool.findUnique({
        where: { id: newPool.id },
        include: {
          hub: true, destination: true,
          lead: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } },
          members: { include: { user: { select: { id: true, name: true, email: true, gender: true, defaultUpiId: true } } } }
        }
      })
    })

    if (pool) {
      emitPoolEvent({ type: 'pool-created', poolId: pool.id, timestamp: Date.now() })
    }

    return NextResponse.json({ pool, joined: true, created: true }, { status: 201, headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
