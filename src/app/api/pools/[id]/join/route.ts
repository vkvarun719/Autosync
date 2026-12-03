import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const { userId } = await req.json()
    const user = await resolveActiveUser(req, userId)
    if (!user) {
      return NextResponse.json(
        { error: 'Session expired. Please log in again.' },
        { status: 401, headers: NO_CACHE_HEADERS }
      )
    }
    const resolvedUserId = user.id

    const result = await prisma.$transaction(async (tx) => {
      const pool = await tx.pool.findUnique({
        where: { id },
        include: { members: true },
      })
      if (!pool) throw new Error('Pool not found')
      if (pool.status !== 'WAITING') throw new Error('Pool is not accepting riders')
      if (pool.seatsAvailable <= 0) throw new Error('Pool is full')
      if (new Date(pool.expiresAt) < new Date()) throw new Error('Pool has expired')

      const existing = pool.members.find((m) => m.userId === resolvedUserId)
      if (existing) throw new Error('Already in pool')

      await tx.pool.update({
        where: { id },
        data: { seatsAvailable: { decrement: 1 } },
      })
      await tx.poolMember.create({
        data: { poolId: id, userId: resolvedUserId },
      })

      return tx.pool.findUnique({
        where: { id },
        include: {
          hub: true,
          destination: true,
          lead: {
            select: { id: true, name: true, email: true, gender: true, defaultUpiId: true },
          },
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  gender: true,
                  defaultUpiId: true,
                  collegeName: true,
                  rollId: true,
                },
              },
            },
          },
        },
      })
    })

    if (result) {
      emitPoolEvent({ type: 'pool-joined', poolId: result.id, timestamp: Date.now() })
    }

    return NextResponse.json({ pool: result }, { headers: NO_CACHE_HEADERS })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
