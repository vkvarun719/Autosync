'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ShieldCheck,
  Mail,
  KeyRound,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  ChevronRight,
  RefreshCw
} from 'lucide-react'
import AutoSyncLogo from '@/components/Logo'

const RVITM_PERSONAS = [
  {
    name: 'Priya Sharma',
    role: 'CSE 3rd Year',
    email: 'rvit22bcs085.rvitm@rvei.edu.in',
    avatar: '👩🏽‍💻',
    index: 0
  },
  {
    name: 'Rahul Verma',
    role: 'ECE 3rd Year',
    email: 'rvit22bec042.rvitm@rvei.edu.in',
    avatar: '👨🏽‍🎓',
    index: 1
  },
  {
    name: 'Ananya Singh',
    role: 'ISE 2nd Year',
    email: 'rvit23bis019.rvitm@rvei.edu.in',
    avatar: '👩🏽‍🔬',
    index: 2
  }
]

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectPath = searchParams.get('redirect') || '/dashboard'

  const [step, setStep] = useState<'EMAIL' | 'OTP'>('EMAIL')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [timerSeconds, setTimerSeconds] = useState(600)

  useEffect(() => {
    let interval: NodeJS.Timeout
    if (step === 'OTP' && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => Math.max(0, prev - 1))
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [step, timerSeconds])

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60)
    const s = secs % 60
    return `${mins}:${s < 10 ? '0' : ''}${s}`
  }

  // Client validation preserved identically
  const validateEmail = (val: string): boolean => {
    const clean = val.trim().toLowerCase()
    return (
      clean.endsWith('.rvitm@rvei.edu.in') ||
      clean.endsWith('@rvei.edu.in') ||
      clean.endsWith('@rvitm.edu.in') ||
      clean.endsWith('@gmail.com') ||
      clean === 'vkvarun719@gmail.com'
    )
  }

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')

    const cleanEmail = email.trim().toLowerCase()

    if (!cleanEmail) {
      setErrorMessage('Please enter your RVITM college email ID.')
      return
    }

    if (!validateEmail(cleanEmail)) {
      setErrorMessage('Only official RVITM student emails (e.g. rvit25bai050.rvitm@rvei.edu.in) are accepted.')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-otp',
          email: cleanEmail
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send verification code')
      }

      setStep('OTP')
      setTimerSeconds(600)
      setSuccessMessage(data.message || `6-digit OTP sent to ${cleanEmail}. Please check your inbox.`)
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to send OTP')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')

    const cleanOtp = otp.trim()
    if (!cleanOtp || cleanOtp.length !== 6) {
      setErrorMessage('Please enter the 6-digit OTP sent to your email.')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify-otp',
          email: email.trim().toLowerCase(),
          otp: cleanOtp
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Invalid or expired OTP')
      }

      localStorage.setItem('autosync_user', JSON.stringify(data.user))
      setSuccessMessage(`Welcome, ${data.user.name}! Heading to RVITM rides...`)

      setTimeout(() => {
        router.push(redirectPath)
      }, 500)
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'OTP verification failed')
    } finally {
      setLoading(false)
    }
  }

  const handleDemoLogin = async (personaIndex: number) => {
    setLoading(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'demo-login',
          persona: personaIndex
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Demo login failed')
      }

      localStorage.setItem('autosync_user', JSON.stringify(data.user))
      setSuccessMessage(`Welcome ${data.user.name}! Connecting to RVITM commute...`)

      setTimeout(() => {
        router.push(redirectPath)
      }, 400)
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md bg-surface border border-line rounded-card p-6 sm:p-8 shadow-card">
      {/* Header Badge & Logo */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <AutoSyncLogo size={32} />
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn bg-nav-active-bg text-nav-active-text text-xs font-bold">
          <ShieldCheck size={14} />
          <span>RVITM Only</span>
        </div>
      </div>

      <h1 className="text-2xl font-extrabold text-ink tracking-tight">Student sign in</h1>
      <p className="text-sm text-muted mt-1 leading-relaxed">
        Share the auto. Split the fare. Zero fees.
      </p>

      {/* Clear institutional college-email-only notice */}
      <div className="mt-4 p-3 rounded-card bg-nav-active-bg border border-line text-nav-active-text text-xs font-medium flex items-start gap-2">
        <ShieldCheck size={15} className="mt-0.5 shrink-0" />
        <span>
          Only official RVITM college email addresses (<strong className="font-bold">usn.rvitm@rvei.edu.in</strong>) are accepted for verified campus pooling.
        </span>
      </div>

      {/* Error State */}
      {errorMessage && (
        <div
          role="alert"
          className="mt-4 p-3.5 bg-danger-bg border border-danger-border text-danger-text rounded-card text-xs font-medium flex items-start gap-2.5"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span className="leading-snug">{errorMessage}</span>
        </div>
      )}

      {/* Success State */}
      {successMessage && (
        <div
          role="status"
          className="mt-4 p-3.5 bg-success-bg border border-success-border text-success-text rounded-card text-xs font-medium flex items-start gap-2.5"
        >
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <span className="leading-snug">{successMessage}</span>
        </div>
      )}

      {/* STEP 1: College Email */}
      {step === 'EMAIL' && (
        <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
          <div>
            <label htmlFor="college-email" className="block text-xs font-bold text-ink mb-1.5">
              College email ID
            </label>
            <div className="relative">
              <input
                id="college-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rvit25bai050.rvitm@rvei.edu.in"
                className="w-full min-h-[44px] pl-3.5 pr-10 py-2.5 rounded-btn border border-line bg-surface text-ink placeholder:text-muted text-sm transition-all duration-150"
              />
              <Mail size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            </div>
            <p className="text-xs text-muted mt-1.5">
              We&apos;ll email a 6-digit one-time verification code to confirm your student ID.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] shadow-card disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Sending code...</span>
              </>
            ) : (
              <>
                <span>Sign in with college email</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>
      )}

      {/* STEP 2: 6-Digit OTP Verification */}
      {step === 'OTP' && (
        <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="otp-code" className="text-xs font-bold text-ink">
                6-digit verification code
              </label>
              <span className="text-xs font-bold text-nav-active-text tabular-nums">
                Expires in {formatTimer(timerSeconds)}
              </span>
            </div>
            <div className="relative">
              <input
                id="otp-code"
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-full min-h-[48px] text-center tracking-widest text-lg font-extrabold py-2.5 px-4 rounded-btn border border-line bg-surface text-ink placeholder:text-muted transition-all duration-150"
              />
              <KeyRound size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            </div>
            <p className="text-xs text-muted mt-1.5 text-center">
              Didn&apos;t receive it? Check your Spam or Updates folder.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
            className="w-full min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] shadow-card disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>Verify &amp; sign in</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setStep('EMAIL')
                setOtp('')
                setErrorMessage('')
              }}
              className="min-h-[44px] px-3 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-subtle transition-all duration-150 cursor-pointer"
            >
              Change email
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSendOtp()}
              className="min-h-[44px] px-3 rounded-btn text-xs font-bold text-nav-active-text hover:bg-nav-active-bg flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} />
              <span>Resend code</span>
            </button>
          </div>
        </form>
      )}

      {/* Demo Personas */}
      <div className="mt-7 pt-5 border-t border-line">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-muted flex items-center gap-1.5">
            <Sparkles size={14} className="text-accent" />
            <span>Instant demo access</span>
          </span>
          <span className="text-xs text-muted">1-click</span>
        </div>

        <div className="space-y-2">
          {RVITM_PERSONAS.map((p) => (
            <button
              key={p.name}
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin(p.index)}
              className="w-full min-h-[44px] text-left p-3 rounded-card border border-line bg-page hover:bg-nav-active-bg hover:border-line-strong transition-all duration-150 flex items-center justify-between group disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-lg shrink-0">{p.avatar}</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-ink group-hover:text-nav-active-text transition-colors duration-150 truncate">
                    {p.name}
                  </div>
                  <div className="text-xs text-muted truncate">
                    {p.role} • {p.email}
                  </div>
                </div>
              </div>
              <ChevronRight size={16} className="text-muted group-hover:text-nav-active-text shrink-0 transition-colors duration-150" />
            </button>
          ))}
        </div>
      </div>

      {/* Back Link */}
      <div className="mt-5 text-center">
        <Link
          href="/"
          className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-subtle transition-all duration-150"
        >
          ← Back to AutoSync home
        </Link>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-page text-ink flex flex-col items-center justify-center p-4 sm:p-6">
      <Suspense
        fallback={
          <div className="w-full max-w-md bg-surface border border-line rounded-card p-8 shadow-card space-y-4 animate-pulse">
            <div className="h-8 w-36 bg-subtle rounded-btn" />
            <div className="h-6 w-48 bg-subtle rounded-btn" />
            <div className="h-12 w-full bg-subtle rounded-btn" />
            <div className="h-11 w-full bg-subtle rounded-btn" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>

      <footer className="mt-6 text-center text-xs text-muted">
        RVITM Campus Commute • Zero platform fees
      </footer>
    </div>
  )
}
