import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { resolveSessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
}

export async function GET(req: NextRequest) {
  try {
    const user = await resolveSessionUser(req)
    if (!user) {
      return NextResponse.json(
        { error: 'Session expired. Please log in again.' },
        { status: 401, headers: NO_CACHE_HEADERS }
      )
    }

    const rides = await prisma.pool.findMany({
      where: {
        OR: [
          { leadId: user.id },
          { members: { some: { userId: user.id } } },
        ],
      },
      select: {
        id: true,
        status: true,
        vehicleType: true,
        totalFare: true,
        splitType: true,
        maxSeats: true,
        leadId: true,
        createdAt: true,
        expiresAt: true,
        hub: { select: { id: true, name: true } },
        destination: { select: { id: true, name: true } },
        members: {
          orderBy: { joinedAt: 'asc' },
          select: {
            id: true,
            userId: true,
            status: true,
            shareAmt: true,
            joinedAt: true,
            user: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ rides }, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error('Failed to fetch ride history:', error)
    return NextResponse.json(
      { error: 'Could not load ride history.' },
      { status: 500, headers: NO_CACHE_HEADERS }
    )
  }
}
