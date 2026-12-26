import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isValidRvitmEmail } from '@/app/api/auth/route'
import { emitPoolEvent } from '@/lib/poolEvents'
import { resolveSessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const sessionUser = await resolveSessionUser(req)
    if (!sessionUser) {
      return NextResponse.json({ error: 'Please log in to join a ride.' }, { status: 401 })
    }
    const userId = sessionUser.id

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, gender: true },
    })
    if (!user || !isValidRvitmEmail(user.email)) {
      return NextResponse.json(
        { error: 'Only verified RVITM students (e.g. usn.rvitm@rvei.edu.in) can join rides.' },
        { status: 403 }
      )
    }

    const pool = await prisma.pool.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        womenOnly: true,
        seatsAvailable: true,
        maxSeats: true,
        expiresAt: true,
        members: { select: { userId: true } },
      },
    })
    if (!pool) throw new Error('Pool not found')
    if (pool.status !== 'WAITING') throw new Error('Pool is not accepting riders')
    if (pool.seatsAvailable <= 0 || pool.members.length >= pool.maxSeats) throw new Error('Pool is full')
    if (pool.expiresAt < new Date()) throw new Error('Pool has expired')
    if (pool.womenOnly && user.gender !== 'FEMALE') {
      throw new Error('Women-only pool is restricted to female riders')
    }

    if (pool.members.some((member) => member.userId === userId)) throw new Error('Already in pool')

    await prisma.$transaction(async (tx) => {
      const seatReserved = await tx.pool.updateMany({
        where: {
          id,
          status: 'WAITING',
          seatsAvailable: { gt: 0 },
          expiresAt: { gt: new Date() },
          womenOnly: pool.womenOnly,
        },
        data: { seatsAvailable: { decrement: 1 } },
      })
      if (seatReserved.count !== 1) throw new Error('Pool is full or no longer accepting riders')

      await tx.poolMember.create({
        data: {
          pool: { connect: { id: pool.id } },
          user: { connect: { id: userId } },
        },
      })
    }, { maxWait: 10000, timeout: 15000 })

    const result = await prisma.pool.findUnique({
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

    emitPoolEvent(id)
    return NextResponse.json({ pool: result })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
