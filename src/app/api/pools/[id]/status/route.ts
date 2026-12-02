import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emitPoolEvent } from '@/lib/pool-events'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()
    const userId = body.userId
    const quickMessage = body.message ?? body.status

    if (!userId || !quickMessage) {
      return NextResponse.json({ error: 'userId and status message required' }, { status: 400 })
    }

    // Update quick status on member
    await prisma.poolMember.updateMany({
      where: { poolId: id, userId },
      data: { quickStatus: quickMessage },
    })

    // Log status update
    await prisma.statusUpdate.create({
      data: { poolId: id, userId, message: quickMessage },
    })

    emitPoolEvent({ type: 'status-updated', poolId: id, timestamp: Date.now() })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
