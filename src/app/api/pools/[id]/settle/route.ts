import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emitPoolEvent } from '@/lib/poolEvents'
import { calculateFareShares } from '@/lib/fareSplitting'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const { totalFare, splitType } = await req.json()

    const pool = await prisma.pool.findUnique({
      where: { id },
      include: {
        destination: true,
        hub: true,
        members: {
          include: {
            user: { select: { id: true, name: true, defaultUpiId: true } },
          },
        },
      },
    })
    if (!pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404 })

    const memberCount = pool.members.length
    if (memberCount === 0) return NextResponse.json({ error: 'No members in pool' }, { status: 400 })

    const shares = calculateFareShares(totalFare, splitType, pool.members, pool.hub, pool.destination)

    await prisma.pool.update({
      where: { id },
      data: { totalFare, splitType },
    })

    for (const member of pool.members) {
      await prisma.poolMember.update({
        where: { id: member.id },
        data: { shareAmt: shares[member.userId] },
      })
    }

    const updatedPool = await prisma.pool.findUnique({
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
    return NextResponse.json({ pool: updatedPool, shares })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
