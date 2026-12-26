import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emitPoolEvent } from '@/lib/poolEvents'

const SIM_NAMES = [
  'Kiran Patel',
  'Rohit Nair',
  'Sneha Reddy',
  'Arjun Mehta',
  'Divya Kumar',
  'Suresh Iyer',
  'Meera Joshi',
]
const SIM_EMAILS_BASE = ['kiran', 'rohit', 'sneha', 'arjun', 'divya', 'suresh', 'meera']
const SIM_GENDER = ['MALE', 'FEMALE', 'FEMALE', 'MALE', 'FEMALE', 'MALE', 'FEMALE']

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const pool = await prisma.pool.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        seatsAvailable: true,
        expiresAt: true,
        womenOnly: true,
      },
    })
    if (!pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404 })
    if (pool.status !== 'WAITING') {
      return NextResponse.json({ error: 'Pool is not accepting riders' }, { status: 400 })
    }
    if (pool.seatsAvailable <= 0) {
      return NextResponse.json({ error: 'Pool is already full' }, { status: 400 })
    }
    if (pool.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Pool has expired' }, { status: 400 })
    }

    const idx = Math.floor(Math.random() * SIM_NAMES.length)
    const timestamp = Date.now().toString().slice(-4)
    const simEmail = `${SIM_EMAILS_BASE[idx]}.${timestamp}@university.edu.in`

    const simUserData = {
      email: simEmail,
      name: SIM_NAMES[idx],
      rollId: `22B${Math.floor(1000 + Math.random() * 9000)}`,
      gender: pool.womenOnly ? 'FEMALE' : SIM_GENDER[idx],
      collegeName: 'Delhi Technological University',
      defaultUpiId: `${SIM_EMAILS_BASE[idx]}@okaxis`,
      emergencyContact: '+91-9811223344',
    }

    const simUser = await prisma.$transaction(async (tx) => {
      const seatReserved = await tx.pool.updateMany({
        where: {
          id,
          status: 'WAITING',
          seatsAvailable: { gt: 0 },
          expiresAt: { gt: new Date() },
        },
        data: { seatsAvailable: { decrement: 1 } },
      })
      if (seatReserved.count !== 1) throw new Error('Pool is full or no longer accepting riders')

      const member = await tx.poolMember.create({
        data: {
          pool: { connect: { id } },
          user: { create: simUserData },
          quickStatus: 'At Gate 2',
        },
        include: { user: true },
      })
      return member.user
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
                rollId: true,
                collegeName: true,
              },
            },
          },
        },
      },
    })

    emitPoolEvent(id)
    return NextResponse.json({ pool: result, simulatedUser: simUser })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
