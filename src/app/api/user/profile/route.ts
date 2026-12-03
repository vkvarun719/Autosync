import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { resolveSessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

const PROFILE_SELECT = {
  id: true,
  email: true,
  name: true,
  rollId: true,
  gender: true,
  phone: true,
  parentName: true,
  parentPhone: true,
  defaultUpiId: true,
  emergencyContact: true,
  collegeName: true,
}

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await resolveSessionUser(req)
    if (!sessionUser) {
      return NextResponse.json({ error: 'Please log in to view your profile.' }, {
        status: 401,
        headers: NO_CACHE_HEADERS,
      })
    }

    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: PROFILE_SELECT,
    })
    if (!user) {
      return NextResponse.json({ error: 'User profile not found.' }, {
        status: 404,
        headers: NO_CACHE_HEADERS,
      })
    }

    return NextResponse.json({ user }, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error('Failed to fetch user profile:', error)
    return NextResponse.json({ error: 'Could not load your profile.' }, {
      status: 500,
      headers: NO_CACHE_HEADERS,
    })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const sessionUser = await resolveSessionUser(req)
    if (!sessionUser) {
      return NextResponse.json({ error: 'Please log in to update your profile.' }, {
        status: 401,
        headers: NO_CACHE_HEADERS,
      })
    }

    const body: unknown = await req.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Profile details must be an object.' }, {
        status: 400,
        headers: NO_CACHE_HEADERS,
      })
    }

    const input = body as Record<string, unknown>
    const updateData: {
      name?: string
      gender?: string
      phone?: string | null
      parentName?: string | null
      parentPhone?: string | null
    } = {}

    if ('name' in input) {
      if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 100) {
        return NextResponse.json({ error: 'Enter a name up to 100 characters.' }, {
          status: 400,
          headers: NO_CACHE_HEADERS,
        })
      }
      updateData.name = input.name.trim()
    }

    if ('gender' in input) {
      const gender = typeof input.gender === 'string' ? input.gender.toUpperCase() : ''
      if (!['FEMALE', 'MALE', 'OTHER'].includes(gender)) {
        return NextResponse.json({ error: 'Select Female, Male, or Other.' }, {
          status: 400,
          headers: NO_CACHE_HEADERS,
        })
      }
      updateData.gender = gender
    }

    for (const field of ['phone', 'parentPhone'] as const) {
      if (!(field in input)) continue
      const value = input[field]
      if (value === null || value === '') {
        updateData[field] = null
      } else if (
        typeof value === 'string' &&
        /^\+?[0-9\s().-]{7,20}$/.test(value.trim()) &&
        value.replace(/\D/g, '').length >= 7 &&
        value.replace(/\D/g, '').length <= 15
      ) {
        updateData[field] = value.trim()
      } else {
        return NextResponse.json({ error: 'Phone numbers must contain 7 to 20 digits or phone symbols.' }, {
          status: 400,
          headers: NO_CACHE_HEADERS,
        })
      }
    }

    if ('parentName' in input) {
      if (input.parentName === null || input.parentName === '') {
        updateData.parentName = null
      } else if (typeof input.parentName === 'string' && input.parentName.trim().length <= 100) {
        updateData.parentName = input.parentName.trim() || null
      } else {
        return NextResponse.json({ error: 'Parent or guardian name must be 100 characters or fewer.' }, {
          status: 400,
          headers: NO_CACHE_HEADERS,
        })
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No valid profile fields were provided.' }, {
        status: 400,
        headers: NO_CACHE_HEADERS,
      })
    }

    const user = await prisma.user.update({
      where: { id: sessionUser.id },
      data: updateData,
      select: PROFILE_SELECT,
    })

    return NextResponse.json({ user }, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    console.error('Failed to update user profile:', error)
    return NextResponse.json({ error: 'Could not save your profile.' }, {
      status: 500,
      headers: NO_CACHE_HEADERS,
    })
  }
}
