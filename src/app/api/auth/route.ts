import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import crypto from 'crypto'
import { sendOtpEmail } from '@/lib/email'
import { createSessionToken, resolveSessionUser } from '@/lib/session'

export const runtime = 'nodejs'

const OTP_CHALLENGE_COOKIE = 'autosync_otp_challenge'

function redactDatabaseUrls(value: string): string {
  return value.replace(/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/\S+/gi, '[database URL redacted]')
}

function redactSensitiveValues(value: string): string {
  return ['SMTP_PASS', 'AUTH_SECRET', 'JWT_SECRET', 'RESEND_API_KEY']
    .map((name) => process.env[name])
    .filter((secret): secret is string => Boolean(secret))
    .reduce((message, secret) => message.split(secret).join('[secret redacted]'), value)
}

function getAuthErrorDetails(error: unknown): { code?: string; message: string } {
  const code =
    error && typeof error === 'object'
      ? 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'errorCode' in error && typeof error.errorCode === 'string'
          ? error.errorCode
          : undefined
      : undefined
  const message = error instanceof Error ? error.message : 'Server error'

  return {
    ...(code ? { code } : {}),
    message: redactSensitiveValues(redactDatabaseUrls(message)),
  }
}

function getDatabaseConfigurationError(): { error: string; status: number } {
  const location = process.env.NODE_ENV === 'production'
    ? 'the deployment environment'
    : 'the local .env file or server environment'
  return {
    error: `Database is not configured. Set DATABASE_URL in ${location} and restart the server.`,
    status: 503,
  }
}

function getAuthErrorResponse(error: unknown): { error: string; status: number } {
  const prismaCode = getAuthErrorDetails(error).code ?? ''

  if (!process.env.DATABASE_URL?.trim()) {
    return getDatabaseConfigurationError()
  }

  if (prismaCode === 'P2021' || prismaCode === 'P2022') {
    return {
      error: 'The database schema is out of date. Run npx prisma db push and redeploy the application.',
      status: 500,
    }
  }

  if (prismaCode === 'P1000') {
    return {
      error: 'The database rejected the configured credentials. Check the username and password in DATABASE_URL.',
      status: 503,
    }
  }

  if (prismaCode === 'P1013') {
    return {
      error: 'DATABASE_URL is invalid. Check its PostgreSQL format and URL-encode special characters.',
      status: 500,
    }
  }

  if (['P1001', 'P1002', 'P1017'].includes(prismaCode)) {
    return {
      error: 'The authentication database is unavailable. Check DATABASE_URL and the database connection.',
      status: 503,
    }
  }

  if (
    process.env.NODE_ENV === 'production' &&
    !process.env.AUTH_SECRET?.trim() &&
    error instanceof Error &&
    error.message.includes('AUTH_SECRET must be configured')
  ) {
    return {
      error: 'Server authentication is not configured. Set AUTH_SECRET in the deployment environment.',
      status: 500,
    }
  }

  return {
    error: 'Authentication failed because of a server error. Check the server logs for details.',
    status: 500,
  }
}

function logAuthError(context: string, error: unknown): void {
  console.error(`[Auth] ${context}`, {
    ...(error instanceof Error ? { name: error.name } : {}),
    ...getAuthErrorDetails(error),
    ...(error instanceof Error && error.stack
      ? {
          stack: error.stack
            .split('\n')
            .slice(0, 4)
            .map(redactDatabaseUrls)
            .join('\n'),
        }
      : {}),
  })
}

function getAllowedDomain(): string {
  return (process.env.ALLOWED_EMAIL_DOMAIN || 'rvei.edu.in').toLowerCase().trim()
}

function getOtpSigningSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SMTP_PASS ||
    process.env.RESEND_API_KEY ||
    'autosync-rvitm-2026-otp-secret'
  )
}

function createOtpChallengeToken(email: string, otp: string, expiresAtMs: number): string {
  const secret = getOtpSigningSecret()
  const salt = crypto.randomBytes(16).toString('hex')
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${salt}:${email}:${otp}:${expiresAtMs}`)
    .digest('hex')
  const payloadB64 = Buffer.from(
    JSON.stringify({ email, expiresAt: expiresAtMs, salt, digest })
  ).toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex')
  return `${payloadB64}.${sig}`
}

function verifyOtpChallengeToken(token: string | undefined, email: string, otp: string): boolean {
  if (!token || !token.includes('.')) return false
  try {
    const [payloadB64, sig] = token.split('.')
    if (!payloadB64 || !sig) return false
    const secret = getOtpSigningSecret()
    const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex')
    if (sig.length !== expectedSig.length) return false
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return false

    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'))
    if (parsed.email !== email || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      return false
    }

    const expectedDigest = crypto
      .createHmac('sha256', secret)
      .update(`${parsed.salt}:${email}:${otp}:${parsed.expiresAt}`)
      .digest('hex')
    if (typeof parsed.digest !== 'string' || parsed.digest.length !== expectedDigest.length) {
      return false
    }
    return crypto.timingSafeEqual(Buffer.from(parsed.digest), Buffer.from(expectedDigest))
  } catch {
    return false
  }
}

export function isValidRvitmEmail(email: string): boolean {
  const cleanEmail = email.toLowerCase().trim()
  const domain = getAllowedDomain()
  const devEmail = process.env.SMTP_USER?.toLowerCase().trim()

  // Allow developer admin email
  if (devEmail && cleanEmail === devEmail) {
    return true
  }

  // Strict RVITM official email format: rvit25bai***.rvitm@rvei.edu.in
  return /^rvit25bai[a-z0-9]{3}\.rvitm@rvei\.edu\.in$/.test(cleanEmail)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { action, email, otp } = body
    const domain = getAllowedDomain()

    if (
      process.env.NODE_ENV === 'production' &&
      !process.env.AUTH_SECRET?.trim() &&
      (action === 'verify-otp' || action === 'demo-login')
    ) {
      return NextResponse.json(
        { error: 'Server authentication is not configured. Set AUTH_SECRET in the deployment environment.' },
        { status: 500 }
      )
    }

    if (action !== 'logout' && !process.env.DATABASE_URL?.trim()) {
      const configurationError = getDatabaseConfigurationError()
      return NextResponse.json(
        { error: configurationError.error },
        { status: configurationError.status }
      )
    }

    // 1. Send OTP Action with Rate Limiting (Max 5 attempts / hour)
    if (action === 'send-otp') {
      if (!email || typeof email !== 'string') {
        return NextResponse.json({ error: 'Please enter your email.' }, { status: 400 })
      }

      const cleanEmail = email.toLowerCase().trim()

      if (!isValidRvitmEmail(cleanEmail)) {
        return NextResponse.json(
          { error: 'Please use your official RVITM student email (e.g. rvit25bai050.rvitm@rvei.edu.in).' },
          { status: 400 }
        )
      }

      // Rate limit check: max 20 requests per hour for active testing
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000)
      const attemptsCount = await prisma.otpVerification.count({
        where: {
          email: cleanEmail,
          createdAt: { gte: oneHourAgo }
        }
      })

      if (attemptsCount >= 20) {
        return NextResponse.json(
          { error: 'Rate limit exceeded. Maximum 20 OTP attempts per hour.' },
          { status: 429 }
        )
      }

      // Generate secure 6-digit OTP
      const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString()
      const expiresAtMs = Date.now() + 10 * 60 * 1000 // 10 minutes
      const expiresAt = new Date(expiresAtMs)

      const otpRecord = await prisma.otpVerification.create({
        data: {
          email: cleanEmail,
          otp: generatedOtp,
          expiresAt
        }
      })

      const hasSmtp = Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())
      const isHttps =
        req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'
      const challengeToken = createOtpChallengeToken(cleanEmail, generatedOtp, expiresAtMs)

      if (!hasSmtp) {
        if (process.env.NODE_ENV === 'production') {
          await prisma.otpVerification.delete({ where: { id: otpRecord.id } }).catch(() => {})
          return NextResponse.json(
            { error: 'Email delivery is not configured on the server.' },
            { status: 503 }
          )
        }

        console.log(`[DEMO OTP FALLBACK] SMTP_USER/SMTP_PASS missing — OTP for ${cleanEmail}: ${generatedOtp}`)
        const response = NextResponse.json({
          success: true,
          demoFallback: true,
          devOtp: generatedOtp,
          message: `Demo verification mode: SMTP is not configured. Use code ${generatedOtp} below to sign in.`,
          provider: 'demo-fallback'
        })

        response.cookies.set(OTP_CHALLENGE_COOKIE, challengeToken, {
          httpOnly: true,
          secure: isHttps,
          sameSite: 'lax',
          path: '/',
          maxAge: 10 * 60
        })

        return response
      }

      // Dispatch OTP directly to the target email via live email service
      const dispatch = await sendOtpEmail({
        toEmail: cleanEmail,
        otp: generatedOtp
      })

      if (!dispatch.success) {
        await prisma.otpVerification.delete({ where: { id: otpRecord.id } }).catch(() => {})
        return NextResponse.json(
          {
            error: dispatch.error || 'Failed to dispatch email. Please verify the address and try again.',
            provider: dispatch.provider,
          },
          { status: 502 }
        )
      }

      const response = NextResponse.json({
        success: true,
        demoFallback: false,
        message: `Live 6-digit access code sent to ${cleanEmail}. Please check your inbox (and Spam/Updates folder)!`,
        provider: dispatch.provider
      })

      response.cookies.set(OTP_CHALLENGE_COOKIE, challengeToken, {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 10 * 60
      })

      return response
    }

    // 2. Verify OTP Action & Session Creation
    if (action === 'verify-otp') {
      if (!email || !otp) {
        return NextResponse.json(
          { error: 'Email and 6-digit OTP are required.' },
          { status: 400 }
        )
      }

      const cleanEmail = email.toLowerCase().trim()
      const cleanOtp = otp.toString().trim()

      if (!isValidRvitmEmail(cleanEmail)) {
        return NextResponse.json(
          { error: 'Please use your official RVITM student email (e.g. rvit25bai050.rvitm@rvei.edu.in).' },
          { status: 400 }
        )
      }

      // Verify OTP against active database records OR signed stateless challenge cookie (serverless-safe)
      const verificationRecord = await prisma.otpVerification.findFirst({
        where: {
          email: cleanEmail,
          otp: cleanOtp,
          expiresAt: { gt: new Date() }
        },
        orderBy: { createdAt: 'desc' }
      })

      const challengeCookie = req.cookies.get(OTP_CHALLENGE_COOKIE)?.value
      const challengeValid = verifyOtpChallengeToken(challengeCookie, cleanEmail, cleanOtp)

      if (!verificationRecord && !challengeValid) {
        return NextResponse.json(
          { error: 'Invalid or expired OTP. Please check and try again.' },
          { status: 400 }
        )
      }

      // Clean up used OTP records
      if (verificationRecord) {
        await prisma.otpVerification.delete({
          where: { id: verificationRecord.id }
        }).catch(() => {})
      }

      const prefix = cleanEmail.split('@')[0]
      const usnCandidate = prefix.split('.')[0]
      const rollId = usnCandidate.toUpperCase()
      const formattedName = rollId.startsWith('RVIT')
        ? `Student ${rollId}`
        : `${prefix} (RVITM)`

      const user = await prisma.user.upsert({
        where: { email: cleanEmail },
        create: {
          email: cleanEmail,
          name: formattedName,
          rollId: rollId || '1RVITM',
          collegeName: 'R V Institute of Technology and Management',
          defaultUpiId: `${prefix.replace(/\./g, '')}@okhdfc`,
        },
        update: {},
      })

      // Create cryptographically secure session token
      const sessionExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
      const sessionToken = createSessionToken(user, sessionExpiry.getTime())

      await prisma.session.create({
        data: {
          token: sessionToken,
          userId: user.id,
          expiresAt: sessionExpiry
        }
      })

      const isHttps =
        req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'

      const response = NextResponse.json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          rollId: user.rollId,
          gender: user.gender,
          defaultUpiId: user.defaultUpiId,
          emergencyContact: user.emergencyContact,
          collegeName: user.collegeName
        }
      })

      // Set httpOnly session cookie and clear OTP challenge cookie
      response.cookies.set('autosync_session', sessionToken, {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 // 7 days
      })
      response.cookies.set(OTP_CHALLENGE_COOKIE, '', {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 0
      })

      return response
    }

    // 3. Demo Persona Instant Login (Pre-seeded RVITM students)
    if (action === 'demo-login') {
      const demoEmails = [
        'rvit22bcs085.rvitm@rvei.edu.in',
        'rvit22bec042.rvitm@rvei.edu.in',
        'rvit23bis019.rvitm@rvei.edu.in'
      ]
      const personaIndex = Number.isInteger(body.persona) ? body.persona : 0
      if (personaIndex < 0 || personaIndex >= demoEmails.length) {
        return NextResponse.json({ error: 'Invalid demo persona.' }, { status: 400 })
      }
      const personaEmail = demoEmails[personaIndex]
      const user = await prisma.user.upsert({
        where: { email: personaEmail },
        create: {
          email: personaEmail,
          name: personaIndex === 0 ? 'Priya Sharma' : personaIndex === 1 ? 'Rahul Verma' : 'Ananya Singh',
          rollId: personaIndex === 0 ? 'RVIT22BCS085' : personaIndex === 1 ? 'RVIT22BEC042' : 'RVIT23BIS019',
          gender: personaIndex === 1 ? 'MALE' : 'FEMALE',
          collegeName: 'R V Institute of Technology and Management',
        },
        update: {},
      })

      const sessionExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      const sessionToken = createSessionToken(user, sessionExpiry.getTime())
      await prisma.session.create({
        data: {
          token: sessionToken,
          userId: user.id,
          expiresAt: sessionExpiry
        }
      })

      const response = NextResponse.json({
        success: true,
        user
      })

      const isHttps =
        req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'

      response.cookies.set('autosync_session', sessionToken, {
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60
      })

      return response
    }

    // 4. Logout Action
    if (action === 'logout') {
      const sessionToken = req.cookies.get('autosync_session')?.value
      if (sessionToken) {
        await prisma.session.delete({ where: { token: sessionToken } }).catch(() => {})
      }

      const response = NextResponse.json({ success: true })
      response.cookies.set('autosync_session', '', {
        httpOnly: true,
        path: '/',
        maxAge: 0
      })
      return response
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    logAuthError('Request failed', error)
    const response = getAuthErrorResponse(error)
    const details = getAuthErrorDetails(error)
    return NextResponse.json(
      {
        error: details.message || 'Server error',
        diagnostic: response.error,
        details: details.message,
        ...(details.code ? { code: details.code } : {}),
      },
      { status: response.status }
    )
  }
}

// GET /api/auth: Returns authenticated user profile from session cookie
export async function GET(req: NextRequest) {
  try {
    const user = await resolveSessionUser(req)
    if (!user) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 })
    }

    return NextResponse.json(
      {
        authenticated: true,
        user
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    )
  } catch (error) {
    logAuthError('Session lookup failed', error)
    const response = getAuthErrorResponse(error)
    const details = getAuthErrorDetails(error)
    return NextResponse.json(
      {
        authenticated: false,
        user: null,
        error: details.message || 'Server error',
        diagnostic: response.error,
        details: details.message,
        ...(details.code ? { code: details.code } : {}),
      },
      { status: response.status }
    )
  }
}
