import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * Resolve an existing User from the provided userId, falling back to the
 * active autosync_session cookie if the client sent a stale ID.
 */
export async function resolveActiveUser(req: NextRequest, userId?: string | null) {
  if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId } })
    if (user) return user
  }

  const sessionToken = req.cookies.get('autosync_session')?.value
  if (!sessionToken) return null

  const session = await prisma.session.findUnique({
    where: { token: sessionToken },
    include: { user: true },
  })

  if (!session || session.expiresAt < new Date()) return null
  return session.user
}
