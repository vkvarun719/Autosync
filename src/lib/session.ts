import crypto from 'crypto'
import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

export interface SessionUser {
  id: string
  name: string
  email: string
  rollId: string
  gender: string | null
  phone: string | null
  parentName: string | null
  parentPhone: string | null
  defaultUpiId: string | null
  emergencyContact: string | null
  collegeName: string | null
}

interface SignedSessionClaims {
  user: SessionUser
  expiresAt: number
}

function getOtpSigningSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SMTP_PASS ||
    process.env.RESEND_API_KEY ||
    'autosync-rvitm-2026-otp-secret'
  )
}

function getSessionSigningSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim()
  if (secret) return secret
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET must be configured for production sessions')
  }
  return getOtpSigningSecret()
}

export function createSessionToken(user: SessionUser, expiresAt: number): string {
  const payload = Buffer.from(JSON.stringify({ user, expiresAt })).toString('base64url')
  const signature = crypto.createHmac('sha256', getSessionSigningSecret()).update(payload).digest('hex')
  return `${payload}.${signature}`
}

function readSessionToken(token: string): SignedSessionClaims | null {
  try {
    const [payload, signature, extra] = token.split('.')
    if (!payload || !signature || extra || !/^[a-f0-9]{64}$/i.test(signature)) return null

    const expectedSignature = crypto.createHmac('sha256', getSessionSigningSecret()).update(payload).digest('hex')
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) return null

    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SignedSessionClaims
    const user = claims?.user
    if (
      !user?.id ||
      !user.email ||
      !user.name ||
      typeof claims.expiresAt !== 'number' ||
      claims.expiresAt <= Date.now()
    ) {
      return null
    }

    return claims
  } catch {
    return null
  }
}

export async function resolveSessionUser(req: NextRequest): Promise<SessionUser | null> {
  const sessionToken = req.cookies.get('autosync_session')?.value
  if (!sessionToken) return null

  const signedSession = readSessionToken(sessionToken)
  if (signedSession) {
    const user = await prisma.user.findUnique({ where: { id: signedSession.user.id } })
    if (!user) return null
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      rollId: user.rollId,
      gender: user.gender,
      phone: user.phone,
      parentName: user.parentName,
      parentPhone: user.parentPhone,
      defaultUpiId: user.defaultUpiId,
      emergencyContact: user.emergencyContact,
      collegeName: user.collegeName,
    }
  }

  const session = await prisma.session.findUnique({
    where: { token: sessionToken },
    include: { user: true },
  })

  if (!session || session.expiresAt < new Date()) return null

  const { user } = session
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    rollId: user.rollId,
    gender: user.gender,
    phone: user.phone,
    parentName: user.parentName,
    parentPhone: user.parentPhone,
    defaultUpiId: user.defaultUpiId,
    emergencyContact: user.emergencyContact,
    collegeName: user.collegeName,
  }
}
