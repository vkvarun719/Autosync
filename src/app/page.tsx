'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowRight,
  ShieldCheck,
  QrCode,
  Users,
  MapPin,
  Sparkles,
  AlertCircle,
  Loader2,
  CheckCircle2,
  X,
  ChevronRight
} from 'lucide-react'
import AutoSyncLogo from '@/components/Logo'

const DEMO_PERSONAS = [
  {
    name: 'Priya Sharma',
    role: 'CSE 3rd Year',
    avatar: '👩🏽‍💻',
    index: 0,
  },
  {
    name: 'Rahul Verma',
    role: 'ECE 3rd Year',
    avatar: '👨🏽‍🎓',
    index: 1,
  },
  {
    name: 'Ananya Singh',
    role: 'ISE 2nd Year',
    avatar: '👩🏽‍🔬',
    index: 2,
  }
]

export default function LandingPage() {
  const router = useRouter()
  const [modalOpen, setModalOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    const userStr = localStorage.getItem('autosync_user')
    if (userStr) {
      try {
        const parsed = JSON.parse(userStr)
        if (parsed?.id) {
          router.push('/dashboard')
        }
      } catch {
        localStorage.removeItem('autosync_user')
      }
    }
  }, [router])

  const openDemoModal = () => {
    setErrorMessage('')
    setSuccessMessage('')
    setModalOpen(true)
  }

  const handleDemoLogin = async (personaIndex: number) => {
    setLoading(true)
    setErrorMessage('')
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
      if (!res.ok) throw new Error(data.error || 'Failed to login with student account')

      localStorage.setItem('autosync_user', JSON.stringify(data.user))
      if (data.token) localStorage.setItem('autosync_token', data.token)

      setSuccessMessage(`Welcome, ${data.user.name}! Heading to campus rides...`)
      setTimeout(() => {
        router.push('/dashboard')
      }, 350)
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col">
      {/* Header Navbar */}
      <header className="w-full border-b border-line sticky top-0 z-40 bg-surface/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-[72px] flex items-center justify-between gap-4">
          <AutoSyncLogo size={34} />

          <div className="flex items-center gap-3 sm:gap-5">
            <a
              href="#how-it-works"
              className="min-h-[44px] px-3 rounded-btn text-sm font-bold text-muted hover:text-ink hover:bg-subtle transition-all duration-150 hidden sm:inline-flex items-center"
            >
              How it works
            </a>
            <Link
              href="/login"
              className="min-h-[44px] px-5 rounded-btn border border-line bg-surface hover:bg-subtle text-ink text-sm font-bold transition-all duration-150 shadow-card inline-flex items-center justify-center"
            >
              Login
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:py-20 w-full flex-1 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-btn border border-line bg-nav-active-bg text-nav-active-text text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-accent" />
              <span>Commute app for RVITM students only</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-ink leading-[1.12]">
              Share the auto.<br />
              <span className="text-accent">Split the fare.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted max-w-xl leading-relaxed">
              Coordinate shared autos and cabs from transit hubs with verified RVITM students. Zero platform fees and instant direct UPI split.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <span className="px-3 py-1.5 rounded-btn border border-line bg-surface text-xs font-bold text-muted shadow-card">
                📍 300m pickup radius
              </span>
              <span className="px-3 py-1.5 rounded-btn border border-line bg-surface text-xs font-bold text-muted shadow-card">
                👥 Max 4 riders
              </span>
              <span className="px-3 py-1.5 rounded-btn border border-line bg-nav-active-bg text-xs font-bold text-nav-active-text">
                ✨ ₹0 platform fee
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <Link
                href="/login"
                className="min-h-[48px] px-7 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-2 shadow-card transition-all duration-150 active:scale-[0.99]"
              >
                <span>Get started</span>
                <ArrowRight size={16} />
              </Link>
              <button
                type="button"
                onClick={openDemoModal}
                className="min-h-[48px] px-6 rounded-btn border border-line bg-surface hover:bg-subtle text-ink font-bold text-sm flex items-center justify-center gap-2 shadow-card transition-all duration-150 cursor-pointer"
              >
                <Sparkles size={16} className="text-accent" />
                <span>Try demo</span>
              </button>
            </div>
          </div>

          {/* Right Column: Daylight Preview Card */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-sm rounded-card border border-line bg-surface p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-accent" />
                  <span className="text-xs font-extrabold text-ink uppercase tracking-wider">Ride leaving soon</span>
                </div>
                <span className="text-xs font-bold text-nav-active-text bg-nav-active-bg px-2.5 py-0.5 rounded-btn">
                  3 of 3 filled
                </span>
              </div>

              <div className="bg-page p-3.5 rounded-card border border-line space-y-2">
                <div className="flex items-center gap-2.5 text-xs font-bold text-ink">
                  <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
                  <span>Konanakunte Cross Metro</span>
                </div>
                <div className="w-0.5 h-3 bg-line-strong ml-1" />
                <div className="flex items-center gap-2.5 text-xs font-bold text-nav-active-text">
                  <MapPin size={13} className="shrink-0" />
                  <span>RVITM Campus Gate</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between p-2.5 rounded-btn bg-page border border-line text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">👩🏽‍💻</span>
                    <div>
                      <span className="font-bold text-ink block">Priya (Lead)</span>
                      <span className="text-xs text-muted">At Gate 1</span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-nav-active-text">₹30</span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-btn bg-page border border-line text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">👨🏽‍🎓</span>
                    <div>
                      <span className="font-bold text-ink block">Rahul</span>
                      <span className="text-xs text-muted">2 mins away</span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-nav-active-text">₹30</span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-btn bg-page border border-line text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">👩🏽‍🔬</span>
                    <div>
                      <span className="font-bold text-ink block">Ananya</span>
                      <span className="text-xs text-muted">Spotted auto</span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-nav-active-text">₹30</span>
                </div>
              </div>

              <div className="pt-1 flex items-center justify-between text-xs text-muted">
                <span>Auto Total: ₹90 (UPI split)</span>
                <span className="font-bold text-ink">Zero fees</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-line py-16 bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-xl mx-auto mb-12 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              How it works
            </h2>
            <p className="text-sm text-muted">
              Three simple steps to cheaper and safer daily campus commutes.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center font-extrabold text-sm">
                1
              </div>
              <h3 className="text-base font-extrabold text-ink">Pick your transit stop</h3>
              <p className="text-sm text-muted leading-relaxed">
                Choose from 6 fixed metro stations and pickup junctions heading to RVITM.
              </p>
            </div>

            <div className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center font-extrabold text-sm">
                2
              </div>
              <h3 className="text-base font-extrabold text-ink">Match with students</h3>
              <p className="text-sm text-muted leading-relaxed">
                Get paired instantly with verified RVITM peers leaving within 10 minutes.
              </p>
            </div>

            <div className="rounded-card border border-line bg-page p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center font-extrabold text-sm">
                3
              </div>
              <h3 className="text-base font-extrabold text-ink">Split fare via UPI</h3>
              <p className="text-sm text-muted leading-relaxed">
                Pay your fair share directly to the Ride Lead with a single UPI QR scan.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 border-t border-line bg-page">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-xl mx-auto mb-12 space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Built for student life
            </h2>
            <p className="text-sm text-muted">
              Clean, fast, and zero commission on every ride.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-card border border-line bg-surface p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-accent flex items-center justify-center">
                <QrCode size={20} />
              </div>
              <h3 className="text-base font-extrabold text-ink">Instant UPI split</h3>
              <p className="text-sm text-muted leading-relaxed">
                Dynamic QR codes for GPay, PhonePe, and Paytm. Zero platform fees.
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-accent flex items-center justify-center">
                <ShieldCheck size={20} />
              </div>
              <h3 className="text-base font-extrabold text-ink">Safety &amp; women-only pool</h3>
              <p className="text-sm text-muted leading-relaxed">
                Verified college emails, auto plate logging, and 1-tap emergency SOS.
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-6 space-y-3 shadow-card">
              <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-accent flex items-center justify-center">
                <Users size={20} />
              </div>
              <h3 className="text-base font-extrabold text-ink">Live coordination</h3>
              <p className="text-sm text-muted leading-relaxed">
                Live seat counter, countdown timer, and quick status updates.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line py-8 bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted">
          <div className="flex items-center gap-2">
            <AutoSyncLogo size={24} showText={false} />
            <span className="font-bold text-ink">AutoSync</span>
            <span>•</span>
            <span>Share the auto. Split the fare.</span>
          </div>
          <div>
            <span>Peer-to-peer student carpooling utility. Zero platform commission.</span>
          </div>
        </div>
      </footer>

      {/* Demo Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-line rounded-card max-w-md w-full p-6 shadow-card relative space-y-5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close modal"
              className="absolute right-4 top-4 min-w-[44px] min-h-[44px] rounded-btn border border-line text-muted hover:text-ink hover:bg-subtle flex items-center justify-center transition-all duration-150 cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="pr-10">
              <h3 className="text-lg font-extrabold text-ink">Explore AutoSync</h3>
              <p className="text-xs text-muted mt-0.5">
                Pick a demo student persona or sign in with your RVITM college email.
              </p>
            </div>

            {errorMessage && (
              <div role="alert" className="p-3 bg-danger-bg border border-danger-border text-danger-text rounded-card text-xs font-medium flex items-start gap-2">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div role="status" className="p-3 bg-success-bg border border-success-border text-success-text rounded-card text-xs font-medium flex items-center gap-2">
                <CheckCircle2 size={15} className="shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            <div className="space-y-2.5">
              {DEMO_PERSONAS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(p.index)}
                  className="w-full min-h-[56px] text-left p-3.5 rounded-card border border-line hover:border-accent bg-page hover:bg-nav-active-bg transition-all duration-150 flex items-center justify-between group disabled:opacity-50 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{p.avatar}</span>
                    <div>
                      <div className="text-sm font-bold text-ink group-hover:text-nav-active-text transition-colors duration-150">
                        {p.name}
                      </div>
                      <div className="text-xs text-muted">
                        {p.role}
                      </div>
                    </div>
                  </div>
                  {loading ? (
                    <Loader2 size={16} className="animate-spin text-accent" />
                  ) : (
                    <ChevronRight size={16} className="text-muted group-hover:text-nav-active-text transition-colors duration-150" />
                  )}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-line">
              <Link
                href="/login"
                className="w-full min-h-[44px] rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-2 transition-all duration-150"
              >
                <span>Sign in with college email</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
