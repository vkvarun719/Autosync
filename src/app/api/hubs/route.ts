import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { ensurePickupHubs } from '@/lib/hubs'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    await ensurePickupHubs(undefined, true)
    const hubs = await prisma.hub.findMany()
    const destinations = await prisma.destination.findMany()
    return NextResponse.json(
      { hubs, destinations },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    )
  } catch {
    return NextResponse.json(
      { error: 'Campus hubs are temporarily unavailable. Check the database connection and try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
