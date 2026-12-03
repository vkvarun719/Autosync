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

    const user = await prisma.user.findUnique({ where: { id: userId } })
    if (!user || !isValidRvitmEmail(user.email)) {
      return NextResponse.json(
        { error: 'Only verified RVITM students (e.g. usn.rvitm@rvei.edu.in) can join rides.' },
        { status: 403 }
      )
    }

    const result = await prisma.$transaction(async (tx) => {
      const pool = await tx.pool.findUnique({
        where: { id },
        include: { members: true },
      })
      const memberUser = await tx.user.findUnique({ where: { id: userId }, select: { id: true } })
      if (!memberUser) throw new Error('User not found')
      if (!pool) throw new Error('Pool not found')
      if (pool.status !== 'WAITING') throw new Error('Pool is not accepting riders')
      if (pool.seatsAvailable <= 0 || pool.members.length >= pool.maxSeats) throw new Error('Pool is full')
      if (new Date(pool.expiresAt) < new Date()) throw new Error('Pool has expired')
      if (pool.womenOnly && user.gender !== 'FEMALE') {
        throw new Error('Women-only pool is restricted to female riders')
      }

      const existing = pool.members.find((m) => m.userId === userId)
      if (existing) throw new Error('Already in pool')

      await tx.pool.update({
        where: { id },
        data: { seatsAvailable: { decrement: 1 } },
      })
      await tx.poolMember.create({
        data: {
          pool: { connect: { id: pool.id } },
          user: { connect: { id: memberUser.id } },
        },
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

    emitPoolEvent(id)
    return NextResponse.json({ pool: result })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
