import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emitPoolEvent } from '@/lib/pool-events'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const pool = await prisma.pool.findUnique({
      where: { id },
      include: {
        hub: true,
        destination: true,
        lead: {
          select: {
            id: true,
            name: true,
            email: true,
            gender: true,
            defaultUpiId: true,
          },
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
                emergencyContact: true,
              },
            },
          },
        },
      },
    })
    if (!pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404, headers: NO_CACHE_HEADERS })
    return NextResponse.json({ pool }, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()
    const { vehicleNumber, sosTriggered, status, leadId } = body

    const updateData: Record<string, unknown> = {}
    if (vehicleNumber !== undefined) updateData.vehicleNumber = vehicleNumber
    if (sosTriggered !== undefined) updateData.sosTriggered = sosTriggered
    if (status !== undefined) updateData.status = status
    if (leadId !== undefined) updateData.leadId = leadId

    const pool = await prisma.pool.update({
      where: { id },
      data: updateData,
      include: {
        hub: true,
        destination: true,
        lead: {
          select: {
            id: true,
            name: true,
            email: true,
            gender: true,
            defaultUpiId: true,
          },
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
    emitPoolEvent({ type: 'pool-updated', poolId: pool.id, timestamp: Date.now() })
    return NextResponse.json({ pool }, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
