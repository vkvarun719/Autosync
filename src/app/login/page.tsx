'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ShieldCheck,
  Mail,
  KeyRound,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  ChevronRight,
  RefreshCw,
  MapPin,
  Users,
  QrCode,
  Shield,
  Clock,
  Navigation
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
  const [gender, setGender] = useState('')
  const [otp, setOtp] = useState('')
  const [devOtp, setDevOtp] = useState<string | null>(null)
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
    setDevOtp(null)

    const cleanEmail = email.trim().toLowerCase()

    if (!cleanEmail) {
      setErrorMessage('Please enter your RVITM college email ID.')
      return
    }

    if (!validateEmail(cleanEmail)) {
      setErrorMessage('Only official RVITM student emails (e.g. rvit25bai050.rvitm@rvei.edu.in) are accepted.')
      return
    }

    if (!gender) {
      setErrorMessage('Please select your gender before continuing.')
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
      if (data.devOtp) {
        setDevOtp(String(data.devOtp))
        setSuccessMessage('Verification code generated in demo mode (SMTP not configured).')
      } else {
        setSuccessMessage(data.message || `6-digit OTP sent to ${cleanEmail}. Please check your inbox.`)
      }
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
          otp: cleanOtp,
          gender
        })
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Invalid or expired OTP')
      }

      localStorage.setItem('autosync_user', JSON.stringify(data.user))
      setDevOtp(null)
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
    <div
      id="login-card"
      className="w-full max-w-md mx-auto lg:mx-0 lg:ml-auto bg-surface border border-line rounded-card p-6 sm:p-7 shadow-card"
    >
      {/* Header Badge & Title */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-ink tracking-tight">
            Student sign in
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Verify your campus ID to join or post rides
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn bg-accent text-accent-contrast text-xs font-bold shrink-0">
          <ShieldCheck size={14} />
          <span>RVITM Only</span>
        </div>
      </div>

      {/* Institutional college-email-only notice */}
      <div className="p-3 rounded-card bg-blush-tint border border-line text-ink text-xs font-medium flex items-start gap-2">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-accent" />
        <span>
          Only official RVITM student emails (<strong className="font-bold">usn.rvitm@rvei.edu.in</strong>) are accepted for verified campus pooling.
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
        <form onSubmit={handleSendOtp} className="mt-4 space-y-3.5">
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
                className="w-full min-h-[44px] pl-3.5 pr-10 py-2.5 rounded-btn border border-line-strong bg-surface text-ink placeholder:text-muted text-sm font-medium transition-all duration-150"
              />
              <Mail size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-accent pointer-events-none" />
            </div>
            <p className="text-xs text-muted mt-1.5">
              We&apos;ll send a 6-digit one-time verification code to confirm your student ID.
            </p>
          </div>

          <div>
            <label htmlFor="student-gender" className="block text-xs font-bold text-ink mb-1.5">
              Gender
            </label>
            <select
              id="student-gender"
              required
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-btn border border-line-strong bg-surface text-ink text-sm font-medium transition-all duration-150"
            >
              <option value="" disabled>Select your gender</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
            </select>
            <p className="text-xs text-muted mt-1.5">
              This profile choice is used to apply women-only ride matching.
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
        <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3.5">
          {devOtp && (
            <div
              role="note"
              className="p-3 rounded-card bg-blush-tint border border-line-strong text-ink text-xs flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-nav-active-text">
                  Demo OTP (SMTP not configured)
                </div>
                <div className="text-muted mt-0.5">
                  Use verification code:{' '}
                  <strong className="font-mono text-sm tracking-widest text-ink">{devOtp}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOtp(devOtp)}
                className="min-h-[36px] px-3 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-xs shrink-0 transition-all duration-150 cursor-pointer"
              >
                Use code
              </button>
            </div>
          )}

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
                className="w-full min-h-[48px] text-center tracking-widest text-lg font-extrabold py-2.5 px-4 rounded-btn border border-line-strong bg-surface text-ink placeholder:text-muted transition-all duration-150"
              />
              <KeyRound size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-accent pointer-events-none" />
            </div>
            {!devOtp && (
              <p className="text-xs text-muted mt-1.5 text-center">
                Didn&apos;t receive it? Check your Spam or Updates folder.
              </p>
            )}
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
                setDevOtp(null)
                setErrorMessage('')
                setSuccessMessage('')
              }}
              className="min-h-[44px] px-3 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-subtle transition-all duration-150 cursor-pointer"
            >
              Change email
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSendOtp()}
              className="min-h-[44px] px-3 rounded-btn text-xs font-bold text-nav-active-text hover:bg-blush-tint flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} />
              <span>Resend code</span>
            </button>
          </div>
        </form>
      )}

      {/* Demo Personas */}
      <div className="mt-6 pt-5 border-t border-line">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-bold text-ink flex items-center gap-1.5">
            <Sparkles size={14} className="text-accent" />
            <span>Instant demo access</span>
          </span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-accent text-accent-contrast">
            1-click
          </span>
        </div>

        <div className="space-y-2">
          {RVITM_PERSONAS.map((p) => (
            <button
              key={p.name}
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin(p.index)}
              className="w-full min-h-[44px] text-left p-2.5 rounded-card border border-line bg-page hover:bg-blush-tint hover:border-line-strong transition-all duration-150 flex items-center justify-between group disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg shrink-0">{p.avatar}</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-ink truncate">
                    {p.name}
                  </div>
                  <div className="text-[11px] text-muted truncate">
                    {p.role} • {p.email}
                  </div>
                </div>
              </div>
              <ChevronRight size={16} className="text-accent shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-page text-ink grid grid-cols-1 lg:grid-cols-12">
      <div className="order-2 min-w-0 lg:order-1 lg:col-span-7 lg:h-screen lg:overflow-y-auto">
      {/* Top Sticky Navbar */}
      <header className="w-full border-b border-line sticky top-0 z-40 bg-surface/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-[68px] flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center min-h-[44px]">
            <AutoSyncLogo size={32} />
          </Link>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-1">
            <a
              href="#about-app"
              className="min-h-[44px] px-3.5 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-subtle inline-flex items-center transition-all duration-150"
            >
              About
            </a>
            <a
              href="#how-it-works"
              className="min-h-[44px] px-3.5 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-subtle inline-flex items-center transition-all duration-150"
            >
              How it works
            </a>
            <a
              href="#safety"
              className="min-h-[44px] px-3.5 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-subtle inline-flex items-center transition-all duration-150"
            >
              Safety
            </a>
            <a
              href="#upi-split"
              className="min-h-[44px] px-3.5 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-subtle inline-flex items-center transition-all duration-150"
            >
              Split rides
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-btn bg-accent text-accent-contrast text-xs font-bold shadow-card">
              <ShieldCheck size={14} />
              <span>RVITM Campus</span>
            </span>
          </div>
        </div>
      </header>

      {/* HERO SECTION: Prominent Login Card + Value Proposition */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Hero Column */}
          <div className="lg:col-span-12 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-btn bg-accent text-accent-contrast text-xs font-bold shadow-card">
              <span className="w-2 h-2 rounded-full bg-blush-light" />
              <span>AutoSync · Student-Only Cab &amp; Auto Pooling</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-ink leading-[1.12]">
              Share the auto.<br />
              <span className="text-accent">Split the fare.</span><br />
              Arrive together.
            </h1>

            <p className="text-base sm:text-lg text-muted max-w-xl leading-relaxed">
              Coordinate shared autos and cabs from Bangalore metro stations and bus hubs straight to RVITM with verified campus peers—zero platform fees and instant UPI splitting.
            </p>

            {/* Quick Highlight Chips */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3 py-1.5 rounded-btn border border-line bg-surface text-xs font-bold text-ink shadow-card inline-flex items-center gap-1.5">
                <MapPin size={14} className="text-accent" />
                <span>6 fixed transit hubs</span>
              </span>
              <span className="px-3 py-1.5 rounded-btn border border-line bg-surface text-xs font-bold text-ink shadow-card inline-flex items-center gap-1.5">
                <Users size={14} className="text-accent" />
                <span>300m smart clustering</span>
              </span>
              <span className="px-3 py-1.5 rounded-btn bg-accent text-accent-contrast text-xs font-bold shadow-card inline-flex items-center gap-1.5">
                <QrCode size={14} />
                <span>₹0 commission</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#about-app"
                className="min-h-[44px] px-5 rounded-btn border border-line-strong bg-surface hover:bg-blush-tint text-ink font-bold text-sm inline-flex items-center gap-2 shadow-card transition-all duration-150"
              >
                <span>About the app</span>
                <ArrowDown size={15} className="text-accent" />
              </a>
              <Link
                href="/"
                className="min-h-[44px] px-4 rounded-btn text-xs font-bold text-muted hover:text-ink hover:bg-surface/60 inline-flex items-center transition-all duration-150"
              >
                ← Back to home
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* SECTION 1: About the App & How RVITM Student Cab-Pooling Works */}
      <section id="about-app" className="border-t border-line bg-surface py-16 sm:py-20">
        <div id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center px-3 py-1 rounded-btn bg-blush-tint border border-line text-nav-active-text text-xs font-bold uppercase tracking-wider">
              About AutoSync
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              How RVITM student cab &amp; auto pooling works
            </h2>
            <p className="text-sm sm:text-base text-muted leading-relaxed">
              Built for daily RVITM commutes from metro stations and nearby junctions, AutoSync groups riders heading to campus within a 10-minute window so nobody rides solo or overpays.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-accent text-accent-contrast flex items-center justify-center font-extrabold text-sm">
                1
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Choose your pickup stop
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Select from 6 campus transit hubs—Konanakunte Cross Metro, Yelchenahalli, JP Nagar 6th Phase, Gottigere, Anjanapura, or Bannerghatta—and pick Auto or Cab.
              </p>
            </article>

            <article className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-accent text-accent-contrast flex items-center justify-center font-extrabold text-sm">
                2
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Match &amp; sync in real time
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Your ride request is saved immediately to the shared campus backend and appears live on other students&apos; devices with instant join updates and status chips.
              </p>
            </article>

            <article className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-accent text-accent-contrast flex items-center justify-center font-extrabold text-sm">
                3
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Split fare &amp; ride safely
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                The Ride Lead logs the driver fare, generates per-rider UPI QR codes automatically, and everyone tracks settlement with zero app commission.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* SECTION 2: Dusty Blue Showcase Band — Verified Campus Safety Benefits */}
      <section id="safety" className="bg-accent text-accent-contrast py-16 sm:py-20 border-y border-line">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-btn bg-blush-light text-ink text-xs font-bold uppercase tracking-wider">
                <Shield size={13} className="text-accent" />
                <span>Verified Campus Safety</span>
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Student-only rides with built-in safety guardrails
              </h2>
              <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                Every pool is protected by RVITM domain verification, strict vehicle seat limits, and emergency readiness from pickup to campus gate.
              </p>
            </div>

            <a
              href="#login-card"
              className="min-h-[44px] px-5 rounded-btn bg-surface hover:bg-blush-light text-ink font-bold text-sm inline-flex items-center justify-center gap-2 shadow-card transition-all duration-150 self-start md:self-auto shrink-0"
            >
              <span>Sign in to start a ride</span>
              <ArrowUp size={15} className="text-accent" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="rounded-card border border-white/20 bg-white/10 backdrop-blur-xs p-6 space-y-3">
              <div className="w-10 h-10 rounded-btn bg-blush-light text-ink flex items-center justify-center">
                <ShieldCheck size={20} className="text-accent" />
              </div>
              <h3 className="text-base font-extrabold text-white">
                Verified student-only access
              </h3>
              <p className="text-sm text-white/85 leading-relaxed">
                6-digit OTP sign-in validates official <strong className="text-white">@rvei.edu.in</strong> student emails so you always know which classmate and roll number you are riding with.
              </p>
            </article>

            <article className="rounded-card border border-white/20 bg-white/10 backdrop-blur-xs p-6 space-y-3">
              <div className="w-10 h-10 rounded-btn bg-blush-light text-ink flex items-center justify-center">
                <Users size={20} className="text-accent" />
              </div>
              <h3 className="text-base font-extrabold text-white">
                Women-only pools &amp; RTO limits
              </h3>
              <p className="text-sm text-white/85 leading-relaxed">
                Women-only matching uses the gender saved to your profile at sign-in. Gender is self-reported; the server checks that saved value when creating or joining a pool. Auto and Cab seat limits are enforced server-side.
              </p>
            </article>

            <article className="rounded-card border border-white/20 bg-white/10 backdrop-blur-xs p-6 space-y-3">
              <div className="w-10 h-10 rounded-btn bg-blush-light text-ink flex items-center justify-center">
                <Navigation size={20} className="text-accent" />
              </div>
              <h3 className="text-base font-extrabold text-white">
                Plate logger &amp; 1-Tap SOS
              </h3>
              <p className="text-sm text-white/85 leading-relaxed">
                Record the auto or cab registration plate in the live waiting room, copy a shareable trip summary in one click, or trigger 112 and your emergency contact.
              </p>
            </article>

            <article className="rounded-card border border-white/20 bg-white/10 backdrop-blur-xs p-6 space-y-3">
              <div className="w-10 h-10 rounded-btn bg-blush-light text-ink flex items-center justify-center">
                <Users size={20} className="text-accent" />
              </div>
              <h3 className="text-base font-extrabold text-white">
                One-tap parent ride sharing
              </h3>
              <p className="text-sm text-white/85 leading-relaxed">
                Save a parent or guardian number in your profile, then call or share the ride route through WhatsApp from an active ride card. Sharing is initiated by you.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="border-b border-line bg-page py-12 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-btn bg-surface border border-line text-nav-active-text text-xs font-bold uppercase tracking-wider shadow-card">
            <RefreshCw size={13} className="text-accent" />
            <span>Real-time cross-device syncing</span>
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Ride requests stay in sync across student devices
          </h2>
          <p className="text-sm sm:text-base text-muted leading-relaxed max-w-3xl">
            New ride requests, joins, and status changes are stored by the shared backend and refreshed on connected dashboards. A persistent PostgreSQL database keeps the same ride data available across app instances.
          </p>
        </div>
      </section>

      {/* SECTION 3: Easy Fare-Splitting Steps */}
      <section id="upi-split" className="bg-page py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-btn bg-surface border border-line text-nav-active-text text-xs font-bold uppercase tracking-wider shadow-card">
              <QrCode size={13} className="text-accent" />
              <span>Easy Fare Splitting</span>
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Split rides in seconds—direct UPI, ₹0 platform fees
            </h2>
            <p className="text-sm sm:text-base text-muted leading-relaxed">
              No awkward change counting at the campus gate. The Ride Lead enters the total meter or cab fare once, chooses Equal or Distance-weighted split, and every co-rider gets a scannable UPI QR code and deep link for GPay, PhonePe, Paytm, or BHIM.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="rounded-card border border-line bg-surface p-4 space-y-1 shadow-card">
                <div className="text-xs font-extrabold text-ink flex items-center gap-1.5">
                  <Clock size={14} className="text-accent" />
                  <span>10-minute priority window</span>
                </div>
                <p className="text-xs text-muted">
                  Longest-waiting students are matched first so you depart on time.
                </p>
              </div>
              <div className="rounded-card border border-line bg-surface p-4 space-y-1 shadow-card">
                <div className="text-xs font-extrabold text-ink flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-accent" />
                  <span>Live paid tracker</span>
                </div>
                <p className="text-xs text-muted">
                  Ride Leads can transfer leadership and mark each peer&apos;s share paid.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-card bg-surface text-ink p-6 sm:p-7 shadow-card border border-line-strong space-y-5">
              <div className="flex items-center justify-between border-b border-line pb-3.5">
                <span className="text-xs font-bold uppercase tracking-wider text-nav-active-text">
                  Example Auto Split
                </span>
                <span className="px-2.5 py-0.5 rounded-btn bg-accent text-accent-contrast text-xs font-bold">
                  0% fee
                </span>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between py-2 border-b border-line">
                  <span className="text-muted">Total driver fare (3 riders)</span>
                  <span className="font-extrabold text-ink">₹90</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-line">
                  <span className="text-muted">Equal UPI share per student</span>
                  <span className="font-extrabold text-accent">₹30.00</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-muted">Platform commission</span>
                  <span className="font-extrabold text-ink">₹0.00</span>
                </div>
              </div>

              <a
                href="#login-card"
                className="w-full min-h-[44px] rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-2 transition-all duration-150 shadow-card"
              >
                <span>Sign in with student email</span>
                <ArrowUp size={15} />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="mt-auto bg-surface text-ink border-t border-line py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <AutoSyncLogo size={24} showText={false} />
            <span className="font-extrabold text-ink">AutoSync</span>
            <span className="text-muted">•</span>
            <span className="text-muted">RVITM Campus Commute • Zero platform fees</span>
          </div>
          <a
            href="#login-card"
            className="min-h-[44px] px-4 rounded-btn bg-blush-tint hover:bg-accent hover:text-accent-contrast border border-line text-ink font-bold inline-flex items-center gap-1.5 transition-all duration-150"
          >
            <span>Back to sign in</span>
            <ArrowUp size={13} />
          </a>
        </div>
      </footer>
      </div>

      <aside
        id="login-card"
        className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-0 lg:h-screen flex items-center justify-center p-4 sm:p-8 bg-page border-t lg:border-t-0 lg:border-l border-line"
      >
        <div className="w-full max-w-md">
          <Suspense
            fallback={
              <div className="w-full bg-surface border border-line rounded-card p-8 shadow-card space-y-4 animate-pulse">
                <div className="h-8 w-36 bg-subtle rounded-btn" />
                <div className="h-6 w-48 bg-subtle rounded-btn" />
                <div className="h-12 w-full bg-subtle rounded-btn" />
                <div className="h-11 w-full bg-subtle rounded-btn" />
              </div>
            }
          >
            <LoginForm />
          </Suspense>
        </div>
      </aside>
    </div>
  )
}
