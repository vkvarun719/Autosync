import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { emitPoolEvent } from '@/lib/poolEvents'

export const dynamic = 'force-dynamic'
export const revalidate = 0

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
    if (!pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404 })
    return NextResponse.json(
      { pool },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    )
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
    const { vehicleNumber, sosTriggered, sosActive, status, leadId, liveLat, liveLng } = body
    if (sosActive !== undefined && typeof sosActive !== 'boolean') {
      return NextResponse.json({ error: 'SOS status must be a boolean.' }, { status: 400 })
    }
    if (liveLat !== undefined || liveLng !== undefined) {
      if (
        typeof liveLat !== 'number' ||
        typeof liveLng !== 'number' ||
        !Number.isFinite(liveLat) ||
        !Number.isFinite(liveLng) ||
        liveLat < -90 ||
        liveLat > 90 ||
        liveLng < -180 ||
        liveLng > 180
      ) {
        return NextResponse.json({ error: 'Live coordinates must be valid latitude and longitude values.' }, { status: 400 })
      }
    }

    const updateData: Record<string, unknown> = {}
    if (vehicleNumber !== undefined) updateData.vehicleNumber = vehicleNumber
    if (liveLat !== undefined && liveLng !== undefined) {
      updateData.liveLat = liveLat
      updateData.liveLng = liveLng
    }
    if (sosTriggered !== undefined) updateData.sosTriggered = sosTriggered
    if (sosActive !== undefined) updateData.sosTriggered = sosActive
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
    emitPoolEvent(id)
    return NextResponse.json({ pool })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
