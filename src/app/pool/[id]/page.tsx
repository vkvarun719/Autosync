'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter, useParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import {
  Users,
  Shield,
  ShieldAlert,
  AlertTriangle,
  Copy,
  CheckCircle2,
  ChevronLeft,
  Crown,
  PhoneCall,
  QrCode,
  Check,
  Loader2,
  MessageSquare,
  DollarSign,
  UserPlus,
  RefreshCw,
  ExternalLink,
  Navigation,
  AlertCircle
} from 'lucide-react'
import AppShell, { type NavTab } from '@/components/AppShell'
import QuickStatusBar from '@/components/pool/QuickStatusBar'
import SosEmergencyCard from '@/components/pool/SosEmergencyCard'
import RideAppHandoff from '@/components/RideAppHandoff'
import { usePoolSync, broadcastPoolChange, syncSessionUser } from '@/lib/usePoolSync'
import { buildUpiDeepLink } from '@/lib/fareSplitting'
import type { Pool, User } from '@/types'

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[220px] bg-subtle rounded-card flex items-center justify-center text-muted text-xs">
      Loading route map...
    </div>
  ),
})

const UpiQrCode = dynamic(() => import('@/components/UpiQrCode'), {
  ssr: false,
})

export default function PoolWaitingRoomPage() {
  const router = useRouter()
  const params = useParams()
  const poolId = params?.id as string

  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [pool, setPool] = useState<Pool | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [actionError, setActionError] = useState('')
  const [simulating, setSimulating] = useState(false)
  const [simulatingLive, setSimulatingLive] = useState(false)
  const [rideUpdating, setRideUpdating] = useState(false)
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null)
  const lastLiveUpdateAt = useRef(0)
  const lastLocalCoordsAt = useRef(0)
  const latestLiveCoords = useRef<{ lat: number; lng: number } | null>(null)

  const [myStatus, setMyStatus] = useState('')
  const [sendingStatus, setSendingStatus] = useState(false)

  const [fareInput, setFareInput] = useState('')
  const [splitMode, setSplitMode] = useState<'EQUAL' | 'PROPORTIONAL'>('EQUAL')
  const [settling, setSettling] = useState(false)
  const [selectedRiderForQr, setSelectedRiderForQr] = useState<string | null>(null)

  const [plateInput, setPlateInput] = useState('')
  const [savingPlate, setSavingPlate] = useState(false)
  const [boardingOption, setBoardingOption] = useState<'street' | 'app'>('street')
  const [sosModalOpen, setSosModalOpen] = useState(false)

  useEffect(() => {
    let active = true
    syncSessionUser(
      (u) => {
        if (active) setCurrentUser(u)
      },
      () => {
        if (active) router.push('/login')
      }
    )
    return () => {
      active = false
    }
  }, [router])

  const fetchPoolData = useCallback(async () => {
    if (!poolId) return
    try {
      const res = await fetch(`/api/pools/${poolId}`, { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to fetch ride')
      setPool(data.pool)
      setErrorMsg('')
      if (data.pool?.vehicleNumber && document.activeElement?.id !== 'plate-number') {
        setPlateInput(data.pool.vehicleNumber)
      }
      if (data.pool?.totalFare && document.activeElement?.id !== 'driver-fare') {
        setFareInput(String(data.pool.totalFare))
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error syncing ride')
    } finally {
      setLoading(false)
    }
  }, [poolId])

  const sendLiveCoords = useCallback(async (coords: { lat: number; lng: number }) => {
    latestLiveCoords.current = coords
    lastLocalCoordsAt.current = Date.now()
    setLiveCoords(coords)
    if (!poolId || Date.now() - lastLiveUpdateAt.current < 2500) return

    lastLiveUpdateAt.current = Date.now()
    try {
      const res = await fetch(`/api/pools/${poolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ liveLat: coords.lat, liveLng: coords.lng }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not publish live location')
      setPool(data.pool)
      broadcastPoolChange(poolId)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not publish live location')
    }
  }, [poolId])

  const finishSimulation = useCallback(() => {
    if (latestLiveCoords.current) {
      lastLiveUpdateAt.current = 0
      void sendLiveCoords(latestLiveCoords.current)
    }
    setSimulatingLive(false)
  }, [sendLiveCoords])

  usePoolSync(fetchPoolData, 3000)

  useEffect(() => {
    if (
      pool?.liveLat != null &&
      pool.liveLng != null &&
      Date.now() - lastLocalCoordsAt.current >= 5000
    ) {
      setLiveCoords({ lat: pool.liveLat, lng: pool.liveLng })
    }
  }, [pool?.liveLat, pool?.liveLng])

  useEffect(() => {
    if (
      pool?.status !== 'ACTIVE' ||
      !currentUser ||
      currentUser.id !== pool.leadId ||
      simulatingLive
    ) {
      return
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setActionError('Live GPS is unavailable in this browser. You can use Simulate Live Movement to test.')
      return
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        void sendLiveCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        })
      },
      (error) => {
        setActionError(`Live GPS unavailable: ${error.message}. You can use Simulate Live Movement to test.`)
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    )

    return () => navigator.geolocation.clearWatch(watchId)
  }, [currentUser, pool?.leadId, pool?.status, sendLiveCoords, simulatingLive])

  const [timeLeft, setTimeLeft] = useState<string>('10:00')
  useEffect(() => {
    if (!pool?.createdAt) return
    const updateCountdown = () => {
      const created = new Date(pool.createdAt).getTime()
      const expiry = created + 10 * 60 * 1000
      const now = Date.now()
      const diff = Math.max(0, expiry - now)

      const mins = Math.floor(diff / 60000)
      const secs = Math.floor((diff % 60000) / 1000)
      setTimeLeft(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`)
    }
    updateCountdown()
    const timer = setInterval(updateCountdown, 1000)
    return () => clearInterval(timer)
  }, [pool?.createdAt])

  const handleLogout = async () => {
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' })
      })
    } catch {}
    localStorage.removeItem('autosync_user')
    localStorage.removeItem('autosync_token')
    router.push('/login')
  }

  const handleNavTab = (tab: NavTab) => {
    router.push(`/dashboard?tab=${tab}`)
  }

  const handleSimulateRider = async () => {
    if (!poolId) return
    setSimulating(true)
    setActionError('')
    try {
      const res = await fetch(`/api/pools/${poolId}/simulate-rider`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to simulate student')
      broadcastPoolChange(poolId)
      await fetchPoolData()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Simulation failed')
    } finally {
      setSimulating(false)
    }
  }

  const handleSendQuickStatus = async (status: string) => {
    if (!poolId || !currentUser) return
    setSendingStatus(true)
    setActionError('')
    try {
      const res = await fetch(`/api/pools/${poolId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id, status }),
      })
      if (!res.ok) throw new Error('Status update failed')
      setMyStatus(status)
      broadcastPoolChange(poolId)
      await fetchPoolData()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not update status')
    } finally {
      setSendingStatus(false)
    }
  }

  const handleSavePlate = async () => {
    if (!poolId || !plateInput.trim()) return
    setSavingPlate(true)
    setActionError('')
    try {
      const res = await fetch(`/api/pools/${poolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleNumber: plateInput.trim() }),
      })
      if (!res.ok) throw new Error('Failed to update plate')
      broadcastPoolChange(poolId)
      await fetchPoolData()
      setCopyFeedback('Auto registration number saved!')
      setTimeout(() => setCopyFeedback(null), 2500)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not save vehicle plate')
    } finally {
      setSavingPlate(false)
    }
  }

  const handleRideStatusChange = async (status: 'ACTIVE' | 'COMPLETED') => {
    if (!poolId) return
    setRideUpdating(true)
    setActionError('')
    try {
      const res = await fetch(`/api/pools/${poolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not update ride status')
      setPool(data.pool)
      if (status === 'COMPLETED') setSimulatingLive(false)
      broadcastPoolChange(poolId)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not update ride status')
    } finally {
      setRideUpdating(false)
    }
  }

  const handleCalculateFare = async () => {
    const total = parseFloat(fareInput)
    if (isNaN(total) || total <= 0) {
      setActionError('Please enter a valid fare amount in ₹ INR.')
      return
    }

    setSettling(true)
    setActionError('')
    try {
      const res = await fetch(`/api/pools/${poolId}/settle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalFare: total,
          splitType: splitMode,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to calculate split')
      broadcastPoolChange(poolId)
      await fetchPoolData()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Calculation failed')
    } finally {
      setSettling(false)
    }
  }

  const handleMarkPaid = async (targetUserId: string) => {
    if (!poolId) return
    setActionError('')
    try {
      await fetch(`/api/pools/${poolId}/mark-paid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: targetUserId }),
      })
      broadcastPoolChange(poolId)
      await fetchPoolData()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not mark paid')
    }
  }

  const handleTransferLead = async (newLeadId: string) => {
    if (!poolId) return
    setActionError('')
    try {
      await fetch(`/api/pools/${poolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: newLeadId }),
      })
      broadcastPoolChange(poolId)
      await fetchPoolData()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not transfer lead')
    }
  }

  const handleTriggerSOS = async () => {
    if (!poolId) return
    setActionError('')
    try {
      const res = await fetch(`/api/pools/${poolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sosActive: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not activate SOS')
      setPool(data.pool)
      setSosModalOpen(true)
      broadcastPoolChange(poolId)
      try {
        localStorage.setItem(`autosync_sos_${poolId}`, 'true')
      } catch {
        setActionError('SOS is active, but its browser flag could not be saved.')
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not activate SOS')
    }
  }

  const handleDeactivateSOS = async () => {
    if (!poolId) return
    setActionError('')
    try {
      const res = await fetch(`/api/pools/${poolId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sosActive: false }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not deactivate SOS')
      setPool(data.pool)
      setSosModalOpen(false)
      broadcastPoolChange(poolId)
      try {
        localStorage.removeItem(`autosync_sos_${poolId}`)
      } catch {
        setActionError('SOS is deactivated, but its browser flag could not be cleared.')
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not deactivate SOS')
    }
  }

  const isRideLead = currentUser?.id === pool?.leadId
  const leadUpi = pool?.lead?.defaultUpiId || 'campus.autosync@okaxis'
  const leadName = pool?.lead?.name || 'Ride Lead'

  if (loading) {
    return (
      <AppShell activeTab="my-rides" onSelectTab={handleNavTab} currentUser={currentUser} onLogout={handleLogout}>
        <div className="space-y-6 animate-pulse">
          <div className="h-10 w-64 bg-subtle rounded-btn" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              <div className="h-72 bg-surface border border-line rounded-card shadow-card" />
              <div className="h-56 bg-surface border border-line rounded-card shadow-card" />
            </div>
            <div className="lg:col-span-5 space-y-6">
              <div className="h-72 bg-surface border border-line rounded-card shadow-card" />
              <div className="h-44 bg-surface border border-line rounded-card shadow-card" />
            </div>
          </div>
        </div>
      </AppShell>
    )
  }

  if (!pool) {
    return (
      <AppShell activeTab="my-rides" onSelectTab={handleNavTab} currentUser={currentUser} onLogout={handleLogout}>
        <div className="bg-surface border border-line rounded-card p-8 text-center shadow-card max-w-md mx-auto space-y-4">
          <div className="w-12 h-12 rounded-card bg-danger-bg border border-danger-border text-danger-text flex items-center justify-center mx-auto">
            <AlertTriangle size={22} />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-extrabold text-ink">Ride not found</h1>
            <p className="text-sm text-muted">{errorMsg || 'This ride pool may have expired or been closed.'}</p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/dashboard')}
            className="min-h-[44px] px-5 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm transition-all duration-150 cursor-pointer"
          >
            Back to rides
          </button>
        </div>
      </AppShell>
    )
  }

  const seatsOccupied = pool.members.length
  const isFull = pool.seatsAvailable <= 0
  const displayedLiveCoords = liveCoords ?? (
    pool.liveLat != null && pool.liveLng != null
      ? { lat: pool.liveLat, lng: pool.liveLng }
      : null
  )

  return (
    <AppShell activeTab="my-rides" onSelectTab={handleNavTab} currentUser={currentUser} onLogout={handleLogout}>
      <div className="space-y-6">
        {/* Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push('/dashboard')}
            className="min-h-[44px] px-3.5 rounded-btn border border-line bg-surface hover:bg-subtle text-ink text-sm font-bold inline-flex items-center gap-1.5 shadow-card transition-all duration-150 cursor-pointer"
          >
            <ChevronLeft size={16} />
            <span>Back to rides</span>
          </button>

          <div className="flex items-center gap-2.5">
            <span
              className={`text-xs font-bold px-3 py-1.5 rounded-btn border ${
                isFull
                  ? 'bg-success-bg border-success-border text-success-text'
                  : 'bg-nav-active-bg border-line text-nav-active-text'
              }`}
            >
              {isFull ? 'Ride Full' : `${pool.seatsAvailable} seat${pool.seatsAvailable > 1 ? 's' : ''} left`}
            </span>

            <span className="text-xs font-extrabold text-ink px-3 py-1.5 rounded-btn border border-line bg-surface tabular-nums">
              ⏱ {timeLeft}
            </span>

            <button
              type="button"
              onClick={fetchPoolData}
              aria-label="Refresh ride"
              title="Refresh"
              className="min-w-[44px] min-h-[44px] rounded-btn border border-line bg-surface hover:bg-subtle text-muted hover:text-ink flex items-center justify-center shadow-card transition-all duration-150 cursor-pointer"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {/* SOS Alert Bar */}
        {(pool.sosTriggered || sosModalOpen) && (
          <div className="bg-danger-solid text-accent-contrast p-4 rounded-card flex items-center justify-between gap-3 shadow-card">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldAlert size={18} />
              <span>Emergency SOS active for this ride</span>
            </div>
            <button
              type="button"
              onClick={() => setSosModalOpen(true)}
              className="min-h-[44px] bg-surface text-danger-text px-4 rounded-btn font-bold text-xs shadow-card transition-all duration-150 cursor-pointer"
            >
              Details
            </button>
          </div>
        )}

        {/* Inline Error State */}
        {actionError && (
          <div
            role="alert"
            className="bg-danger-bg border border-danger-border text-danger-text p-3.5 rounded-card text-xs font-medium flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError('')}
              className="min-h-[44px] px-3 rounded-btn font-bold text-xs hover:bg-surface transition-all duration-150 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {pool.status !== 'COMPLETED' && pool.status !== 'CANCELLED' && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-3.5 shadow-card">
            <div className="flex items-center gap-2 text-xs font-bold text-ink">
              <span className={`h-2.5 w-2.5 rounded-full ${pool.status === 'ACTIVE' ? 'bg-emerald-500 animate-pulse' : 'bg-muted'}`} />
              <span>{pool.status === 'ACTIVE' ? 'Ride in progress' : 'Ride ready to start'}</span>
              {pool.status === 'ACTIVE' && displayedLiveCoords && (
                <span className="font-medium text-muted">• Live location sharing</span>
              )}
            </div>
            {isRideLead && pool.status === 'WAITING' && (
              <button
                type="button"
                onClick={() => void handleRideStatusChange('ACTIVE')}
                disabled={rideUpdating}
                className="min-h-[42px] rounded-btn bg-accent px-4 text-xs font-bold text-accent-contrast transition hover:bg-accent-hover disabled:opacity-50"
              >
                {rideUpdating ? 'Starting...' : 'Start Ride'}
              </button>
            )}
            {isRideLead && pool.status === 'ACTIVE' && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (simulatingLive) finishSimulation()
                    else setSimulatingLive(true)
                  }}
                  className="min-h-[42px] rounded-btn border border-line bg-page px-3.5 text-xs font-bold text-ink transition hover:bg-subtle"
                >
                  {simulatingLive ? 'Stop Simulation' : 'Simulate Live Movement'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRideStatusChange('COMPLETED')}
                  disabled={rideUpdating}
                  className="min-h-[42px] rounded-btn bg-accent px-4 text-xs font-bold text-accent-contrast transition hover:bg-accent-hover disabled:opacity-50"
                >
                  {rideUpdating ? 'Completing...' : 'Complete Ride'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Main 2-Column Room Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Route, Map & Co-Riders */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-muted">
                    {pool.vehicleType === 'AUTO' ? '🛺 Shared Auto' : '🚕 Shared Cab'} (Max {pool.maxSeats})
                  </div>
                  <h1 className="text-lg sm:text-xl font-extrabold text-ink mt-0.5">
                    {pool.hub.name} → {pool.destination.name}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&origin=${pool.hub.lat},${pool.hub.lng}&destination=${pool.destination.lat},${pool.destination.lng}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 rounded-btn border border-line bg-surface hover:bg-nav-active-bg text-nav-active-text text-xs font-bold inline-flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0"
                  >
                    <Navigation size={13} />
                    <span>Open in Google Maps</span>
                    <ExternalLink size={12} />
                  </a>

                  {pool.womenOnly && (
                    <span className="text-xs font-bold px-2.5 py-1.5 rounded-btn border border-women-border bg-women-bg text-women-text inline-flex items-center gap-1">
                      <Shield size={12} /> Women Only
                    </span>
                  )}
                </div>
              </div>

              <div className="h-52 sm:h-60 w-full rounded-card overflow-hidden border border-line">
                <MapView
                  hubs={[pool.hub]}
                  destinations={[pool.destination]}
                  selectedHub={pool.hub}
                  selectedDest={pool.destination}
                  isLive={pool.status === 'ACTIVE'}
                  liveCoords={displayedLiveCoords}
                  isSimulating={simulatingLive}
                  onLiveCoordsChange={sendLiveCoords}
                  onSimulationComplete={finishSimulation}
                />
              </div>
            </div>

            {/* Co-Riders Manifest */}
            <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <span className="text-sm font-extrabold text-ink flex items-center gap-2">
                  <Users size={16} className="text-accent" />
                  <span>Riders in this pool ({seatsOccupied} of {pool.maxSeats} seats filled)</span>
                </span>
                <span className="text-xs text-muted">Live sync</span>
              </div>

              <div className="space-y-2.5">
                {pool.members.map((member) => {
                  const isLead = member.userId === pool.leadId
                  const isMe = member.userId === currentUser?.id
                  const isPaid = member.status === 'PAID'

                  return (
                    <div
                      key={member.id}
                      className={`p-3.5 rounded-card border flex items-center justify-between transition-all duration-150 ${
                        isMe
                          ? 'border-accent bg-nav-active-bg'
                          : 'border-line bg-page'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-2xl shrink-0">
                          {member.user.gender === 'FEMALE' ? '👩🏽' : '👨🏽'}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-ink truncate">
                              {member.user.name}
                            </span>
                            {isMe && (
                              <span className="text-[11px] bg-accent text-accent-contrast font-bold px-2 py-0.5 rounded">
                                YOU
                              </span>
                            )}
                            {isLead && (
                              <span className="text-[11px] bg-surface border border-line text-nav-active-text font-bold px-2 py-0.5 rounded inline-flex items-center gap-1">
                                <Crown size={11} /> Lead
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted mt-0.5">
                            {member.user.rollId}
                          </div>
                          {member.quickStatus && (
                            <div className="text-xs text-nav-active-text font-medium mt-1 flex items-center gap-1">
                              <MessageSquare size={12} />
                              <span>&quot;{member.quickStatus}&quot;</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        {member.shareAmt ? (
                          <div>
                            <div className="text-sm font-extrabold text-ink">
                              ₹{member.shareAmt}
                            </div>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded inline-block ${
                                isPaid
                                  ? 'bg-success-bg text-success-text border border-success-border'
                                  : 'bg-subtle text-muted'
                              }`}
                            >
                              {isPaid ? 'Paid' : 'Unpaid'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted font-medium">
                            Joined
                          </span>
                        )}

                        {isRideLead && !isLead && (
                          <button
                            type="button"
                            onClick={() => handleTransferLead(member.userId)}
                            className="block min-h-[44px] px-2 text-xs text-nav-active-text hover:underline font-bold cursor-pointer"
                          >
                            Make Lead
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}

                {Array.from({ length: pool.seatsAvailable }).map((_, i) => (
                  <div
                    key={`empty-${i}`}
                    className="p-3.5 rounded-card border border-dashed border-line-strong bg-page text-xs text-muted flex items-center justify-between"
                  >
                    <span>Seat #{seatsOccupied + i + 1} open</span>
                    <span>Waiting for student...</span>
                  </div>
                ))}
              </div>

              {!isFull && (
                <button
                  type="button"
                  onClick={handleSimulateRider}
                  disabled={simulating}
                  className="w-full min-h-[44px] rounded-btn border border-dashed border-accent bg-nav-active-bg hover:bg-subtle text-nav-active-text text-xs font-bold flex items-center justify-center gap-2 transition-all duration-150 disabled:opacity-50 cursor-pointer"
                >
                  {simulating ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Simulating rider...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus size={15} />
                      <span>Simulate another student (Solo test)</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Quick Status Chips */}
            <QuickStatusBar
              myStatus={myStatus}
              sendingStatus={sendingStatus}
              onSendStatus={handleSendQuickStatus}
            />
          </div>

          {/* Right Column: UPI Split & Safety */}
          <div className="lg:col-span-5 space-y-6">
            {pool.status !== 'COMPLETED' && (
              <section className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4">
                <div>
                  <h2 className="text-sm font-extrabold text-ink">Choose how your group boards</h2>
                  <p className="mt-1 text-xs text-muted">
                    One rider can arrange the auto for everyone in this pool.
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Boarding option"
                  className="grid grid-cols-2 gap-1 rounded-btn border border-line bg-page p-1"
                >
                  <button
                    id="boarding-street-tab"
                    type="button"
                    role="tab"
                    aria-selected={boardingOption === 'street'}
                    aria-controls="boarding-option-panel"
                    onClick={() => setBoardingOption('street')}
                    className={`min-h-[42px] rounded-btn px-2 text-xs font-bold transition-all duration-150 ${
                      boardingOption === 'street'
                        ? 'bg-accent text-accent-contrast shadow-card'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    🛺 Street Auto
                  </button>
                  <button
                    id="boarding-app-tab"
                    type="button"
                    role="tab"
                    aria-selected={boardingOption === 'app'}
                    aria-controls="boarding-option-panel"
                    onClick={() => setBoardingOption('app')}
                    className={`min-h-[42px] rounded-btn px-2 text-xs font-bold transition-all duration-150 ${
                      boardingOption === 'app'
                        ? 'bg-accent text-accent-contrast shadow-card'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    📱 Book via App
                  </button>
                </div>

                <div
                  id="boarding-option-panel"
                  role="tabpanel"
                  aria-labelledby={boardingOption === 'street' ? 'boarding-street-tab' : 'boarding-app-tab'}
                >
                  {boardingOption === 'street' ? (
                    <div>
                      <label htmlFor="plate-number" className="block text-xs font-bold text-ink mb-1.5">
                        Auto registration number
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="plate-number"
                          type="text"
                          value={plateInput}
                          onChange={(event) => setPlateInput(event.target.value.toUpperCase())}
                          placeholder="KA 05 AB 1234"
                          className="flex-1 min-h-[44px] text-xs font-bold px-3 rounded-btn border border-line bg-page text-ink uppercase"
                        />
                        <button
                          type="button"
                          onClick={handleSavePlate}
                          disabled={savingPlate || !plateInput.trim()}
                          className="min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-xs transition-all duration-150 disabled:opacity-50 cursor-pointer"
                        >
                          {savingPlate ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <RideAppHandoff
                      pickupName={pool.hub.name}
                      pickupLat={pool.hub.lat}
                      pickupLng={pool.hub.lng}
                      dropName={pool.destination.name}
                      dropLat={pool.destination.lat}
                      dropLng={pool.destination.lng}
                    />
                  )}
                </div>
              </section>
            )}

            {/* Fare Split & UPI QR Card */}
            <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <span className="text-sm font-extrabold text-ink flex items-center gap-2">
                  <DollarSign size={16} className="text-accent" />
                  <span>Fare split &amp; UPI</span>
                </span>
                {isRideLead && (
                  <span className="text-[11px] text-nav-active-text font-bold bg-nav-active-bg px-2.5 py-1 rounded-btn">
                    You are Lead
                  </span>
                )}
              </div>

              {isRideLead && (
                <div className="p-4 rounded-card border border-line bg-page space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="driver-fare" className="block text-xs font-bold text-ink mb-1">
                        Driver fare (₹)
                      </label>
                      <input
                        id="driver-fare"
                        type="number"
                        value={fareInput}
                        onChange={(e) => setFareInput(e.target.value)}
                        placeholder="e.g. 90"
                        className="w-full min-h-[44px] text-sm font-bold px-3 rounded-btn border border-line bg-surface text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="split-rule" className="block text-xs font-bold text-ink mb-1">
                        Split rule
                      </label>
                      <select
                        id="split-rule"
                        value={splitMode}
                        onChange={(e) => setSplitMode(e.target.value as 'EQUAL' | 'PROPORTIONAL')}
                        className="w-full min-h-[44px] text-xs font-bold px-2.5 rounded-btn border border-line bg-surface text-ink"
                      >
                        <option value="EQUAL">Equal</option>
                        <option value="PROPORTIONAL">By Distance</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCalculateFare}
                    disabled={settling}
                    className="w-full min-h-[44px] rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-1.5 transition-all duration-150 disabled:opacity-50 cursor-pointer"
                  >
                    {settling ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <>
                        <Check size={15} />
                        <span>Calculate UPI shares</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {pool.totalFare ? (
                <div className="space-y-3 pt-1">
                  <div className="text-xs text-muted flex items-center justify-between p-3 rounded-btn bg-page border border-line font-medium">
                    <span>Total: <strong className="text-ink">₹{pool.totalFare}</strong></span>
                    <span>Lead UPI: <strong className="text-ink">{leadUpi}</strong></span>
                  </div>

                  <div className="space-y-2.5">
                    {pool.members.map((member) => {
                      const share =
                        member.shareAmt ||
                        (pool.totalFare
                          ? Math.round((pool.totalFare / pool.members.length) * 100) / 100
                          : 0)
                      const isLead = member.userId === pool.leadId
                      const isPaid = member.status === 'PAID'
                      const isCurrentRider = member.userId === currentUser?.id

                      const upiDeepLink = buildUpiDeepLink(leadUpi, leadName, share, pool.id)

                      return (
                        <div
                          key={`split-${member.id}`}
                          className="p-3.5 rounded-card border border-line bg-page space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-ink">
                                {member.user.name}{' '}
                                {isLead && (
                                  <span className="text-nav-active-text font-medium">(Receives)</span>
                                )}
                              </div>
                              <div className="text-base font-extrabold text-ink">
                                ₹{share.toFixed(2)}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {isPaid ? (
                                <span className="text-xs text-success-text bg-success-bg border border-success-border px-2.5 py-1 rounded-btn font-bold flex items-center gap-1">
                                  <CheckCircle2 size={13} /> Paid
                                </span>
                              ) : (
                                isRideLead &&
                                !isLead && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkPaid(member.userId)}
                                    className="min-h-[44px] bg-accent hover:bg-accent-hover text-accent-contrast text-xs font-bold px-3 rounded-btn transition-all duration-150 cursor-pointer"
                                  >
                                    Mark Paid
                                  </button>
                                )
                              )}

                              {!isLead && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedRiderForQr(
                                      selectedRiderForQr === member.id ? null : member.id
                                    )
                                  }
                                  className="min-h-[44px] border border-line bg-surface hover:bg-subtle text-ink text-xs font-bold px-3 rounded-btn flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
                                >
                                  <QrCode size={14} />
                                  <span>{selectedRiderForQr === member.id ? 'Hide' : 'QR'}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {!isLead && (selectedRiderForQr === member.id || isCurrentRider) && (
                            <div className="pt-3 border-t border-line flex flex-col items-center gap-2.5">
                              <UpiQrCode value={upiDeepLink} size={120} />
                              <span className="text-xs text-muted text-center">
                                Scan via GPay, PhonePe, Paytm, or BHIM
                              </span>

                              <div className="w-full flex gap-2">
                                <a
                                  href={upiDeepLink}
                                  className="flex-1 min-h-[44px] rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-xs flex items-center justify-center transition-all duration-150"
                                >
                                  Open UPI App
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(upiDeepLink)
                                    setCopyFeedback('UPI link copied!')
                                    setTimeout(() => setCopyFeedback(null), 2000)
                                  }}
                                  className="min-h-[44px] px-3.5 rounded-btn border border-line bg-surface text-ink text-xs font-bold flex items-center gap-1.5 hover:bg-subtle transition-all duration-150 cursor-pointer"
                                >
                                  <Copy size={13} />
                                  <span>Copy</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted p-4 text-center bg-page rounded-card border border-line">
                  {isRideLead
                    ? 'Enter the driver fare above to compute student shares.'
                    : 'Waiting for Ride Lead to enter driver fare...'}
                </p>
              )}
            </div>

            {/* Ride Safety Card */}
            <SosEmergencyCard
              pool={pool}
              onTriggerSOS={handleTriggerSOS}
              copyFeedback={copyFeedback}
            />
          </div>
        </div>
      </div>

      {/* SOS MODAL */}
      {sosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-surface rounded-card max-w-sm w-full p-6 space-y-4 shadow-card border border-danger-border">
            <div className="flex items-center gap-2 text-danger-text font-extrabold text-base">
              <ShieldAlert size={20} />
              <span>Emergency SOS Protocol</span>
            </div>

            <p className="text-xs text-muted leading-relaxed">
              Ride details flagged. Connect immediately with emergency services or your registered contact:
            </p>

            <div className="space-y-2.5">
              <a
                href="tel:112"
                className="w-full min-h-[44px] bg-danger-solid hover:bg-danger-solid-hover text-accent-contrast rounded-btn font-bold text-xs flex items-center justify-center gap-2 transition-all duration-150"
              >
                <PhoneCall size={15} />
                <span>Call Emergency 112</span>
              </a>

              {currentUser?.emergencyContact && (
                <a
                  href={`tel:${currentUser.emergencyContact}`}
                  className="w-full min-h-[44px] border border-line bg-surface text-ink rounded-btn font-bold text-xs flex items-center justify-center gap-2 hover:bg-subtle transition-all duration-150"
                >
                  <PhoneCall size={15} className="text-accent" />
                  <span>Call Emergency Contact</span>
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={handleDeactivateSOS}
              className="w-full min-h-[44px] rounded-btn bg-danger-solid hover:bg-danger-solid-hover text-accent-contrast text-xs font-bold text-center transition-all duration-150 cursor-pointer"
            >
              Deactivate SOS
            </button>
          </div>
        </div>
      )}
    </AppShell>
  )
}
