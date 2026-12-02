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
  RefreshCw,
  ChevronDown,
  MapPin,
  Users,
  QrCode,
  Shield,
  ArrowUp,
  Check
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
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col">
      {/* HERO SECTION: Prominent Student College Email Login Card */}
      <section
        id="login-hero"
        className="min-h-screen flex flex-col items-center justify-center px-4 py-8 sm:p-6"
      >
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

        <button
          type="button"
          onClick={() => scrollToSection('about-app')}
          className="mt-5 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-xs font-bold text-muted hover:text-ink shadow-card transition-all duration-150 cursor-pointer"
        >
          <span>About the app &amp; how pooling works</span>
          <ChevronDown size={15} className="text-accent" />
        </button>
      </section>

      {/* ABOUT THE APP SHOWCASE */}
      <section
        id="about-app"
        aria-label="About AutoSync"
        className="border-t border-line bg-surface py-14 sm:py-16"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-btn bg-nav-active-bg border border-line text-nav-active-text text-xs font-bold">
              <Sparkles size={13} />
              <span>About AutoSync • RVITM Campus Pooling</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              How student cab &amp; auto pooling works
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              AutoSync connects verified RVITM students heading from nearby metro stations and transit hubs straight to campus—with real-time seat syncing and zero platform commission.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <span className="px-3 py-1.5 rounded-btn border border-line bg-page text-xs font-bold text-muted">
                6 Fixed RVITM Hubs
              </span>
              <span className="px-3 py-1.5 rounded-btn border border-line bg-page text-xs font-bold text-muted">
                300m Match Radius
              </span>
              <span className="px-3 py-1.5 rounded-btn border border-line bg-nav-active-bg text-xs font-bold text-nav-active-text">
                ₹0 Platform Fee
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center font-extrabold text-sm">
                1
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Verify your student ID
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Sign in with your official RVITM email (<span className="font-bold text-ink">usn.rvitm@rvei.edu.in</span>) and a 6-digit OTP delivered straight to your inbox.
              </p>
            </div>

            <div className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center font-extrabold text-sm">
                2
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Raise or join a live ride
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Select your pickup hub—like Konanakunte Cross Metro, Yelachenahalli, or Gottigere—and post an Auto (max 3) or Cab (max 4) pool.
              </p>
            </div>

            <div className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center font-extrabold text-sm">
                3
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Sync &amp; depart together
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Active pools and seat counts sync automatically across student devices so peers can join instantly and coordinate pickup with quick status chips.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CAMPUS-VERIFIED SAFETY BENEFITS */}
      <section
        aria-label="Campus-verified safety benefits"
        className="border-t border-line bg-page py-14 sm:py-16"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-btn bg-success-bg border border-success-border text-success-text text-xs font-bold">
              <ShieldCheck size={13} />
              <span>Campus-Verified Safety</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Ride only with fellow RVITM students
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              Every pool includes built-in verification and trip safety tools designed for daily campus commutes.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-card border border-line bg-surface p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-accent flex items-center justify-center">
                <Users size={20} />
              </div>
              <h3 className="text-base font-extrabold text-ink">
                College-email gated access
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Only verified RVITM student accounts can view, post, or join rides—ensuring you always share your commute with campus peers.
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-women-bg border border-women-border text-women-text flex items-center justify-center">
                <Shield size={20} />
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Women-only pool option
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Toggle the Women-Only option when posting a ride so female students are matched exclusively with RVITM female co-riders.
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-danger-bg border border-danger-border text-danger-text flex items-center justify-center">
                <MapPin size={20} />
              </div>
              <h3 className="text-base font-extrabold text-ink">
                Plate logging &amp; 1-tap SOS
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Record the auto or cab registration number, copy a shareable live trip summary, and trigger 1-tap 112 or emergency contact calling anytime.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* EASY FARE SPLITTING VIA UPI */}
      <section
        aria-label="Easy fare splitting"
        className="border-t border-line bg-surface py-14 sm:py-16"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-btn bg-nav-active-bg border border-line text-nav-active-text text-xs font-bold">
                <QrCode size={13} />
                <span>Direct Peer-to-Peer UPI</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                Easy fare splitting, zero fees
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                Skip awkward cash change or wallet markups. The Ride Lead enters the driver&apos;s fare once, and every co-rider settles directly via UPI.
              </p>

              <div className="space-y-3">
                <div className="flex items-start gap-3 p-3.5 rounded-card border border-line bg-page">
                  <div className="w-6 h-6 rounded-full bg-accent text-accent-contrast flex items-center justify-center shrink-0 mt-0.5">
                    <Check size={13} className="stroke-[3]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-ink">Equal or by-distance splits</div>
                    <p className="text-xs text-muted mt-0.5">
                      Divide the fare evenly across riders or adjust proportionally based on drop-off distance.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-card border border-line bg-page">
                  <div className="w-6 h-6 rounded-full bg-accent text-accent-contrast flex items-center justify-center shrink-0 mt-0.5">
                    <Check size={13} className="stroke-[3]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-ink">Instant UPI QR &amp; app deep links</div>
                    <p className="text-xs text-muted mt-0.5">
                      Scan with GPay, PhonePe, Paytm, or BHIM—pre-filled with the exact share amount and Ride Lead UPI ID.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 rounded-card border border-line bg-page">
                  <div className="w-6 h-6 rounded-full bg-accent text-accent-contrast flex items-center justify-center shrink-0 mt-0.5">
                    <Check size={13} className="stroke-[3]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-ink">Live settlement tracker</div>
                    <p className="text-xs text-muted mt-0.5">
                      Paid confirmations sync across every student&apos;s ride room automatically with 0% commission.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-card border border-line bg-page p-5 shadow-card space-y-4">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div>
                    <span className="text-xs font-bold text-nav-active-text uppercase tracking-wider">
                      Example UPI Split
                    </span>
                    <h3 className="text-base font-extrabold text-ink mt-0.5">
                      Konanakunte Metro → RVITM
                    </h3>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-btn bg-success-bg border border-success-border text-success-text">
                    ₹0 fee
                  </span>
                </div>

                <div className="p-3.5 rounded-card bg-surface border border-line flex items-center justify-between">
                  <span className="text-xs font-medium text-muted">Total Auto Fare (3 riders)</span>
                  <span className="text-lg font-extrabold text-ink">₹90</span>
                </div>

                <div className="space-y-2">
                  <div className="p-3 rounded-btn bg-surface border border-line flex items-center justify-between text-xs">
                    <span className="font-bold text-ink">Priya Sharma (Lead)</span>
                    <span className="font-extrabold text-nav-active-text">₹30 • Receives</span>
                  </div>
                  <div className="p-3 rounded-btn bg-surface border border-line flex items-center justify-between text-xs">
                    <span className="font-bold text-ink">Rahul Verma</span>
                    <span className="font-extrabold text-success-text">₹30 • Paid via UPI</span>
                  </div>
                  <div className="p-3 rounded-btn bg-surface border border-line flex items-center justify-between text-xs">
                    <span className="font-bold text-ink">Ananya Singh</span>
                    <span className="font-extrabold text-success-text">₹30 • Paid via UPI</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToSection('login-hero')}
                  className="w-full min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-2 shadow-card transition-all duration-150 cursor-pointer"
                >
                  <span>Sign in to start pooling</span>
                  <ArrowUp size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-page py-6 px-4 text-center text-xs text-muted">
        RVITM Campus Commute • Zero platform fees
      </footer>
    </div>
  )
}
