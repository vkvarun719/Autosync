'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  MapPin,
  Users,
  Shield,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  Loader2,
  Check,
  Navigation,
  ChevronRight,
  School,
  Plus,
  QrCode,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
} from 'lucide-react'
import AppShell, { type NavTab } from '@/components/AppShell'
import RideCardSkeleton from '@/components/dashboard/RideCardSkeleton'
import RideSafetyActions from '@/components/dashboard/RideSafetyActions'
import ShareTripButton from '@/components/ShareTripButton'
import ProfilePanel from './ProfilePanel'
import { PICKUP_LOCATIONS, DESTINATION_RVITM, LocationPoint } from '@/lib/locations'
import { haversineDistance } from '@/lib/haversine'
import { predictCommuteMetrics } from '@/lib/commutePredictor'
import { buildUpiDeepLink } from '@/lib/fareSplitting'
import { usePoolSync, broadcastPoolChange, syncSessionUser } from '@/lib/usePoolSync'
import {
  cacheHistoryEntries,
  cachePoolForUser,
  cacheRidesForUser,
  mergeRideHistory,
  readCachedRideHistory,
} from '@/lib/rideHistoryCache'
import GoogleRouteMap from '@/components/GoogleRouteMap'
import type { User, Pool, RideHistoryEntry } from '@/types'

const UpiQrCode = dynamic(() => import('@/components/UpiQrCode'), {
  ssr: false,
})

function formatDepartureTime(expiresAtIso: string): string {
  try {
    return new Date(expiresAtIso).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return '--:--'
  }
}

function getMinutesUntil(expiresAtIso: string): number {
  const diffMs = new Date(expiresAtIso).getTime() - Date.now()
  return Math.max(1, Math.ceil(diffMs / 60000))
}

function formatRideDateTime(dateIso: string): string {
  const date = new Date(dateIso)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function estimatePerPersonFare(pool: Pool): number {
  if (pool.totalFare && pool.members.length > 0) {
    return Math.round(pool.totalFare / pool.members.length)
  }
  const straightKm = haversineDistance(
    pool.hub.lat,
    pool.hub.lng,
    pool.destination.lat,
    pool.destination.lng
  ) / 1000
  const roadKm = Math.max(1.0, straightKm * 1.35)
  const autoTotal = Math.max(30, Math.round(30 + Math.max(0, roadKm - 2) * 15))
  const totalEstimated = pool.vehicleType === 'CAB' ? Math.round(autoTotal * 1.3) : autoTotal
  return Math.ceil(totalEstimated / Math.max(1, pool.maxSeats))
}

function DashboardContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const initialTabParam = searchParams.get('tab') as NavTab | null
  const validTabs: NavTab[] = ['find', 'post', 'my-rides', 'history', 'payments', 'profile']
  const [activeTab, setActiveTab] = useState<NavTab>(
    initialTabParam && validTabs.includes(initialTabParam) ? initialTabParam : 'find'
  )

  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [selectedLocation, setSelectedLocation] = useState<LocationPoint>(PICKUP_LOCATIONS[0])
  const [hubFilter, setHubFilter] = useState<string>('ALL')
  const [forecastDate, setForecastDate] = useState<Date>(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setForecastDate(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // Distance API states
  const [distanceLoading, setDistanceLoading] = useState(false)
  const [distanceError, setDistanceError] = useState<string | null>(null)
  const [distanceData, setDistanceData] = useState<{
    distanceKm: number
    durationMin: number
    formattedResult: string
    routeGeometry?: [number, number][]
    source: string
    cached?: boolean
  } | null>(null)

  // Pools & UI states
  const [activePools, setActivePools] = useState<Pool[]>([])
  const poolFetchGeneration = useRef(0)
  const [poolsLoading, setPoolsLoading] = useState(true)
  const [poolsError, setPoolsError] = useState<string | null>(null)
  const [rideHistory, setRideHistory] = useState<RideHistoryEntry[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const historyFetchGeneration = useRef(0)
  const historyLoaded = useRef(false)
  const [joiningPoolId, setJoiningPoolId] = useState<string | null>(null)
  const [vehicleType, setVehicleType] = useState<'AUTO' | 'CAB'>('AUTO')
  const [womenOnly, setWomenOnly] = useState(false)
  const canRequestWomenOnly = currentUser?.gender === 'FEMALE'
  const [matchingLoading, setMatchingLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [alertMsg, setAlertMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  useEffect(() => {
    const tabParam = searchParams.get('tab') as NavTab | null
    if (tabParam && validTabs.includes(tabParam)) {
      setActiveTab(tabParam)
    }
  }, [searchParams])

  // Check auth session identically and sync with central DB session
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

  useEffect(() => {
    if (!canRequestWomenOnly) setWomenOnly(false)
  }, [canRequestWomenOnly])

  // Fetch Distance Matrix to RVITM identically
  const fetchDistance = useCallback(async (location: LocationPoint) => {
    setDistanceLoading(true)
    setDistanceError(null)

    try {
      const res = await fetch(`/api/distance?locationId=${encodeURIComponent(location.id)}`)
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to calculate distance to RVITM')
      }

      setDistanceData({
        distanceKm: data.distanceKm,
        durationMin: data.durationMin,
        formattedResult: data.formattedResult,
        routeGeometry: data.routeGeometry,
        source: data.source,
        cached: data.cached
      })
    } catch (err: unknown) {
      console.error('Distance calculation error:', err)
      setDistanceError(err instanceof Error ? err.message : 'Error calculating distance')
    } finally {
      setDistanceLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDistance(selectedLocation)
  }, [fetchDistance, selectedLocation])

  // Fetch active rides identically (never cached)
  const fetchPools = useCallback(async () => {
    const requestGeneration = ++poolFetchGeneration.current
    try {
      setPoolsError(null)
      const res = await fetch('/api/pools', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not load active rides')
      }
      if (requestGeneration === poolFetchGeneration.current && data.pools) {
        setActivePools(data.pools)
        if (currentUser?.id) {
          cacheRidesForUser(
            currentUser.id,
            data.pools.filter((pool: Pool) =>
              pool.leadId === currentUser.id ||
              pool.members.some((member) => member.userId === currentUser.id)
            )
          )
        }
      }
    } catch (err: unknown) {
      if (requestGeneration === poolFetchGeneration.current) {
        console.error('Failed to fetch pools:', err)
        setPoolsError(err instanceof Error ? err.message : 'Failed to load rides')
      }
    } finally {
      if (requestGeneration === poolFetchGeneration.current) {
        setPoolsLoading(false)
        setRefreshing(false)
      }
    }
  }, [currentUser?.id])

  const fetchRideHistory = useCallback(async () => {
    const requestGeneration = ++historyFetchGeneration.current
    if (!historyLoaded.current) setHistoryLoading(true)
    try {
      setHistoryError(null)
      const res = await fetch('/api/rides/history', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not load ride history')
      }
      if (requestGeneration === historyFetchGeneration.current && Array.isArray(data.rides)) {
        const cachedRides = currentUser?.id ? readCachedRideHistory(currentUser.id) : []
        const mergedRides = mergeRideHistory(data.rides, cachedRides)
        setRideHistory(mergedRides)
        if (currentUser?.id) cacheHistoryEntries(currentUser.id, data.rides)
        historyLoaded.current = true
      }
    } catch (err: unknown) {
      if (requestGeneration === historyFetchGeneration.current) {
        console.error('Failed to fetch ride history:', err)
        setHistoryError(err instanceof Error ? err.message : 'Failed to load ride history')
        if (currentUser?.id) {
          setRideHistory((rides) => mergeRideHistory(rides, readCachedRideHistory(currentUser.id)))
        }
      }
    } finally {
      if (requestGeneration === historyFetchGeneration.current) {
        setHistoryLoading(false)
      }
    }
  }, [currentUser?.id])

  useEffect(() => {
    if (!currentUser?.id) return
    const cachedRides = readCachedRideHistory(currentUser.id)
    if (cachedRides.length > 0) {
      setRideHistory((rides) => mergeRideHistory(rides, cachedRides))
    }
  }, [currentUser?.id])

  const syncDashboardRides = useCallback(() => {
    void fetchPools()
    if (activeTab === 'history' && currentUser) void fetchRideHistory()
  }, [activeTab, currentUser, fetchPools, fetchRideHistory])

  usePoolSync(syncDashboardRides, 3000)

  const handleSelectLocation = (loc: LocationPoint) => {
    if (selectedLocation.id === loc.id && distanceData) return
    setDistanceData(null)
    setDistanceError(null)
    setSelectedLocation(loc)
  }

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

  const handleMatchRide = async () => {
    if (!currentUser) return
    setMatchingLoading(true)
    setAlertMsg(null)

    try {
      const res = await fetch('/api/pools/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hubId: selectedLocation.id,
          hubName: selectedLocation.name,
          hubLat: selectedLocation.lat,
          hubLng: selectedLocation.lng,
          hubType: selectedLocation.type,
          destinationId: DESTINATION_RVITM.id,
          destinationName: DESTINATION_RVITM.name,
          destinationLat: DESTINATION_RVITM.lat,
          destinationLng: DESTINATION_RVITM.lng,
          vehicleType,
          womenOnly,
          userId: currentUser.id
        })
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to match or create ride')

      if (data.pool?.id) {
        cachePoolForUser(currentUser.id, data.pool)
        broadcastPoolChange(data.pool.id)
        await fetchPools()
        router.push(`/pool/${data.pool.id}`)
      }
    } catch (err: unknown) {
      setAlertMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not create or find a ride'
      })
    } finally {
      setMatchingLoading(false)
    }
  }

  const handleJoinPool = async (pool: Pool) => {
    if (!currentUser) return
    const isMyPool = pool.members.some((m) => m.userId === currentUser.id)
    if (isMyPool) {
      router.push(`/pool/${pool.id}`)
      return
    }

    setJoiningPoolId(pool.id)
    setAlertMsg(null)
    try {
      const res = await fetch(`/api/pools/${pool.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id })
      })
      const data = await res.json()
      if (!res.ok) {
        if (typeof data.error === 'string' && data.error.toLowerCase().includes('already in pool')) {
          router.push(`/pool/${pool.id}`)
          return
        }
        throw new Error(data.error || 'Could not join ride')
      }
      if (data.pool) cachePoolForUser(currentUser.id, data.pool)
      await fetchPools()
      broadcastPoolChange(pool.id)
      router.push(`/pool/${pool.id}`)
    } catch (err: unknown) {
      setAlertMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not join this ride'
      })
    } finally {
      setJoiningPoolId(null)
    }
  }

  // Distance-based fare estimates preserved identically
  const distanceKm = distanceData?.distanceKm || 5.0
  const totalAutoFare = Math.max(30, Math.round(30 + Math.max(0, distanceKm - 2) * 15))
  const splitFor3 = Math.ceil(totalAutoFare / 3)
  const splitFor2 = Math.ceil(totalAutoFare / 2)
  const splitFor4 = Math.ceil(Math.round(totalAutoFare * 1.3) / 4)
  const activeRoutePoolsCount = activePools.filter((pool) =>
    pool.hubId === selectedLocation.id &&
    pool.destinationId === DESTINATION_RVITM.id &&
    pool.status === 'WAITING' &&
    pool.seatsAvailable > 0
  ).length
  const commuteForecast = useMemo(
    () => predictCommuteMetrics({
      pickupLat: selectedLocation.lat,
      pickupLng: selectedLocation.lng,
      dropLat: DESTINATION_RVITM.lat,
      dropLng: DESTINATION_RVITM.lng,
      vehicleType,
      activePoolsCount: activeRoutePoolsCount,
      date: forecastDate,
    }),
    [selectedLocation, vehicleType, activeRoutePoolsCount, forecastDate]
  )

  const filteredPools =
    hubFilter === 'ALL'
      ? activePools
      : activePools.filter((p) =>
          p.hub.name.toLowerCase().includes(hubFilter.toLowerCase()) || p.hubId === hubFilter
        )

  const myPools = activePools.filter((p) =>
    p.members.some((m) => m.userId === currentUser?.id)
  )
  const myNextRide = myPools[0] || null

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setAlertMsg(null)
        setActiveTab(tab)
      }}
      currentUser={currentUser}
      onLogout={handleLogout}
    >
      {/* TAB 1: FIND A RIDE */}
      {activeTab === 'find' && (
        <div className="space-y-6">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                Rides leaving soon
              </h1>
              <p className="text-sm text-muted mt-1">
                Share the auto. Split the fare. Zero fees.
              </p>
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-center">
              <button
                type="button"
                onClick={() => {
                  setRefreshing(true)
                  fetchPools()
                }}
                aria-label="Refresh rides"
                title="Refresh rides"
                className="min-w-[44px] min-h-[44px] rounded-btn border border-line bg-surface hover:bg-subtle text-muted hover:text-ink flex items-center justify-center shadow-card transition-all duration-150 cursor-pointer"
              >
                <RefreshCw size={16} className={refreshing ? 'animate-spin text-accent' : ''} />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('post')}
                className="min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center gap-2 shadow-card transition-all duration-150 active:scale-[0.99] whitespace-nowrap cursor-pointer"
              >
                <span>+ Post a ride</span>
              </button>
            </div>
          </div>

          {/* Hub Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setHubFilter('ALL')}
              className={`min-h-[44px] px-3.5 rounded-btn text-xs font-bold shrink-0 border transition-all duration-150 cursor-pointer ${
                hubFilter === 'ALL'
                  ? 'bg-nav-active-bg border-accent text-nav-active-text'
                  : 'bg-surface border-line text-muted hover:text-ink hover:bg-subtle'
              }`}
            >
              All stops ({activePools.length})
            </button>
            {PICKUP_LOCATIONS.map((loc) => {
              const shortName = loc.name.split(' ')[0]
              const isActive = hubFilter === loc.name
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => setHubFilter(isActive ? 'ALL' : loc.name)}
                  className={`min-h-[44px] px-3.5 rounded-btn text-xs font-bold shrink-0 border transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-nav-active-bg border-accent text-nav-active-text'
                      : 'bg-surface border-line text-muted hover:text-ink hover:bg-subtle'
                  }`}
                >
                  {loc.type === 'METRO' ? `${shortName} Metro` : loc.name}
                </button>
              )
            })}
          </div>

          {/* Error Banner */}
          {(poolsError || alertMsg) && (
            <div
              role="alert"
              className="bg-danger-bg border border-danger-border text-danger-text rounded-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-card"
            >
              <div className="flex items-start gap-2.5 text-sm font-medium">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{poolsError || alertMsg?.text}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAlertMsg(null)
                  fetchPools()
                }}
                className="min-h-[44px] px-4 rounded-btn border border-danger-border bg-surface text-danger-text text-xs font-bold hover:bg-subtle transition-all duration-150 shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* 3-Column Ride Card Grid / Loading Skeletons / Empty State */}
          {poolsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <RideCardSkeleton />
              <RideCardSkeleton />
              <RideCardSkeleton />
            </div>
          ) : filteredPools.length === 0 ? (
            <div className="bg-surface border border-line rounded-card p-8 sm:p-10 text-center shadow-card space-y-4">
              <div className="w-12 h-12 rounded-card bg-nav-active-bg text-accent mx-auto flex items-center justify-center">
                <Users size={22} />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-ink">
                  No rides yet, post the first one
                </h2>
                <p className="text-sm text-muted max-w-md mx-auto">
                  Start a shared auto or cab from any of the 6 RVITM pickup hubs and split the fare cleanly via UPI.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('post')}
                className="min-h-[44px] px-5 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm inline-flex items-center gap-2 shadow-card transition-all duration-150 cursor-pointer"
              >
                <Plus size={16} />
                <span>Post a ride</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPools.map((pool) => {
                const seatsFilled = pool.members.length
                const isFull = pool.seatsAvailable <= 0
                const isMyPool = pool.members.some((m) => m.userId === currentUser?.id)
                const perPerson = estimatePerPersonFare(pool)
                const departTime = formatDepartureTime(pool.expiresAt)
                const minsLeft = getMinutesUntil(pool.expiresAt)
                const fillPercent = Math.min(100, Math.round((seatsFilled / pool.maxSeats) * 100))

                return (
                  <article
                    key={pool.id}
                    className="bg-surface border border-line rounded-card p-5 shadow-card flex flex-col justify-between gap-4 hover:border-line-strong transition-all duration-150"
                  >
                    <div className="space-y-3">
                      {/* Route in small muted text + Mode badge */}
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-muted leading-snug">
                          {pool.hub.name} → RVITM
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {pool.womenOnly && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-btn bg-women-bg border border-women-border text-women-text">
                              Women
                            </span>
                          )}
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-btn bg-subtle text-ink">
                            {pool.vehicleType === 'AUTO' ? 'Auto' : 'Cab'}
                          </span>
                        </div>
                      </div>

                      {/* Departure time in large bold text */}
                      <div>
                        <div className="text-2xl font-extrabold text-ink tracking-tight tabular-nums">
                          {departTime}
                        </div>
                        <div className="text-xs text-muted flex items-center gap-1 mt-0.5">
                          <Clock size={12} />
                          <span>Leaves in {minsLeft} min</span>
                        </div>
                      </div>

                      {/* Seat occupancy & Fare split */}
                      <div className="space-y-2 pt-1">
                        <div className="text-sm font-bold text-ink">
                          {seatsFilled} of {pool.maxSeats} seats filled
                        </div>
                        <div className="w-full h-1.5 bg-subtle rounded-full overflow-hidden">
                          <div
                            style={{ width: `${fillPercent}%` }}
                            className="h-full bg-accent rounded-full transition-all duration-150"
                          />
                        </div>
                        <div className="text-sm text-muted">
                          ₹{perPerson} per person · UPI split
                        </div>
                      </div>
                    </div>

                    {/* Full-width Join ride button */}
                    {!isFull && (
                      <ShareTripButton
                        poolId={pool.id}
                        pickupName={pool.hub.name}
                        destinationName={pool.destination.name}
                        seatsRemaining={pool.seatsAvailable}
                        vehicleType={pool.vehicleType === 'AUTO' ? 'Auto' : 'Cab'}
                        vehicleNumber={pool.vehicleNumber}
                        mode={pool.vehicleNumber ? 'SAFETY' : 'INVITE'}
                        variant="compact"
                      />
                    )}
                    <button
                      type="button"
                      disabled={(!isMyPool && isFull) || joiningPoolId === pool.id}
                      onClick={() => handleJoinPool(pool)}
                      className={`w-full min-h-[44px] px-4 rounded-btn font-bold text-sm flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] cursor-pointer ${
                        isMyPool
                          ? 'bg-nav-active-bg text-nav-active-text border border-line hover:bg-subtle'
                          : isFull
                          ? 'bg-subtle text-muted cursor-not-allowed'
                          : 'bg-accent hover:bg-accent-hover text-accent-contrast shadow-card'
                      }`}
                    >
                      {joiningPoolId === pool.id ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Joining...</span>
                        </>
                      ) : isMyPool ? (
                        <span>Joined · Open ride</span>
                      ) : isFull ? (
                        <span>Ride full</span>
                      ) : (
                        <span>Join ride</span>
                      )}
                    </button>
                    {isMyPool && (
                      <RideSafetyActions
                        pool={pool}
                        parentPhone={currentUser?.parentPhone}
                        onOpenProfile={() => setActiveTab('profile')}
                        formatRideDateTime={formatRideDateTime}
                      />
                    )}
                  </article>
                )
              })}
            </div>
          )}

          {/* "Your next ride" summary strip below the grid */}
          {poolsLoading ? (
            <div className="bg-surface border border-line rounded-card p-4 sm:p-5 shadow-card animate-pulse flex items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="h-3.5 w-24 bg-subtle rounded-btn" />
                <div className="h-5 w-60 bg-subtle rounded-btn" />
              </div>
              <div className="h-11 w-28 bg-subtle rounded-btn" />
            </div>
          ) : (
            <section
              aria-label="Your next ride"
              className="bg-surface border border-line rounded-card p-4 sm:p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-nav-active-text">
                  Your next ride
                </div>
                {myNextRide ? (
                  <>
                    <div className="text-base font-extrabold text-ink">
                      {myNextRide.hub.name} → RVITM • {formatDepartureTime(myNextRide.expiresAt)}
                    </div>
                    <p className="text-xs text-muted">
                      {myNextRide.members.length} of {myNextRide.maxSeats} seats filled · ₹{estimatePerPersonFare(myNextRide)} per person · UPI split
                    </p>
                  </>
                ) : (
                  <>
                    <div className="text-sm font-bold text-ink">
                      No upcoming ride joined yet
                    </div>
                    <p className="text-xs text-muted">
                      Join a ride leaving soon above or post your own ride from any RVITM hub.
                    </p>
                  </>
                )}
              </div>

              {myNextRide ? (
                <Link
                  href={`/pool/${myNextRide.id}`}
                  className="min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all duration-150 shrink-0"
                >
                  <span>View details</span>
                  <ChevronRight size={16} />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('my-rides')}
                  className="min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all duration-150 shrink-0 cursor-pointer"
                >
                  <span>View details</span>
                  <ChevronRight size={16} />
                </button>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 2: POST A RIDE (All Pickup Hub + Distance + Match/Create + Map functionality preserved) */}
      {activeTab === 'post' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                Post a ride
              </h1>
              <p className="text-sm text-muted mt-1">
                Pick a transit stop, preview distance &amp; split fare, and match with RVITM peers.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('find')}
              className="min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink font-bold text-sm self-start sm:self-center transition-all duration-150 cursor-pointer"
            >
              Back to rides
            </button>
          </div>

          {/* Fixed Campus Destination Card */}
          <div className="bg-surface border border-line rounded-card p-4 sm:p-5 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center shrink-0">
                <School size={22} />
              </div>
              <div>
                <div className="text-xs font-bold text-nav-active-text uppercase tracking-wider">
                  Fixed Destination • College Campus
                </div>
                <h2 className="text-base font-extrabold text-ink mt-0.5">
                  {DESTINATION_RVITM.name}
                </h2>
                <p className="text-xs text-muted">
                  {DESTINATION_RVITM.area} • {DESTINATION_RVITM.lat.toFixed(4)}, {DESTINATION_RVITM.lng.toFixed(4)}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold px-3 py-1.5 rounded-btn bg-page border border-line text-muted">
              All rides terminate at RVITM
            </span>
          </div>

          {/* 6 Fixed Pickup Locations Grid */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink flex items-center gap-2">
                <Navigation size={16} className="text-accent" />
                <span>Select pickup stop</span>
              </h2>
              <span className="text-xs text-muted">6 Fixed RVITM Hubs</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PICKUP_LOCATIONS.map((loc) => {
                const isSelected = selectedLocation.id === loc.id

                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => handleSelectLocation(loc)}
                    className={`w-full min-h-[72px] p-4 rounded-card border text-left transition-all duration-150 flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'border-accent bg-nav-active-bg shadow-card'
                        : 'border-line bg-surface hover:border-line-strong hover:bg-subtle shadow-card'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-btn flex items-center justify-center shrink-0 transition-colors duration-150 ${
                          isSelected
                            ? 'bg-accent text-accent-contrast'
                            : 'bg-page border border-line text-accent'
                        }`}
                      >
                        <MapPin size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-bold truncate ${isSelected ? 'text-nav-active-text' : 'text-ink'}`}>
                            {loc.name}
                          </span>
                          {loc.type === 'METRO' && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-surface border border-line text-nav-active-text shrink-0">
                              Metro
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted block truncate mt-0.5">
                          {loc.area}
                        </span>
                      </div>
                    </div>

                    <div className="pl-2 shrink-0">
                      {isSelected ? (
                        <div className="w-6 h-6 rounded-full bg-accent text-accent-contrast flex items-center justify-center">
                          <Check size={14} className="stroke-[3]" />
                        </div>
                      ) : (
                        <ChevronRight size={16} className="text-muted" />
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Distance Result & Route Map + Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-5">
              {/* Distance Result / Loading / Error */}
              {distanceLoading ? (
                <div className="bg-surface border border-line rounded-card p-6 shadow-card space-y-3 animate-pulse">
                  <div className="h-4 w-32 bg-subtle rounded-btn" />
                  <div className="h-7 w-56 bg-subtle rounded-btn" />
                  <div className="grid grid-cols-3 gap-2.5 pt-2">
                    <div className="h-16 bg-subtle rounded-btn" />
                    <div className="h-16 bg-subtle rounded-btn" />
                    <div className="h-16 bg-subtle rounded-btn" />
                  </div>
                </div>
              ) : distanceError ? (
                <div
                  role="alert"
                  className="bg-danger-bg border border-danger-border rounded-card p-5 flex items-center justify-between gap-3 text-danger-text shadow-card"
                >
                  <div className="flex items-start gap-2.5 text-xs font-medium">
                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-sm">Route calculation failed</div>
                      <div>{distanceError}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchDistance(selectedLocation)}
                    className="min-h-[44px] px-4 rounded-btn bg-danger-solid hover:bg-danger-solid-hover text-accent-contrast text-xs font-bold shrink-0 transition-all duration-150 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : distanceData ? (
                <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4">
                  <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="text-[11px] font-bold text-nav-active-text uppercase tracking-wider">
                          Route Estimate
                        </span>
                        {distanceData.cached && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-subtle text-muted">
                            24h cached
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-extrabold text-ink tracking-tight">
                        {distanceData.formattedResult}
                      </h3>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-extrabold text-accent">
                        {distanceData.distanceKm} km
                      </div>
                      <div className="text-xs text-muted">
                        ~{distanceData.durationMin} min
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="bg-page border border-line rounded-btn p-2.5">
                      <span className="text-[11px] text-muted block font-medium">3 in Auto</span>
                      <span className="text-sm font-extrabold text-ink mt-0.5 block">₹{splitFor3}</span>
                    </div>
                    <div className="bg-page border border-line rounded-btn p-2.5">
                      <span className="text-[11px] text-muted block font-medium">2 in Auto</span>
                      <span className="text-sm font-extrabold text-ink mt-0.5 block">₹{splitFor2}</span>
                    </div>
                    <div className="bg-page border border-line rounded-btn p-2.5">
                      <span className="text-[11px] text-muted block font-medium">4 in Cab</span>
                      <span className="text-sm font-extrabold text-ink mt-0.5 block">₹{splitFor4}</span>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Post Ride Form Card */}
              <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4">
                <div>
                  <h3 className="text-base font-extrabold text-ink">
                    Ride details
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    From <strong className="text-ink">{selectedLocation.name}</strong> → RVITM campus
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-bold text-ink">
                    Select vehicle mode
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setVehicleType('AUTO')}
                      className={`min-h-[60px] p-3.5 rounded-btn border text-left transition-all duration-150 cursor-pointer ${
                        vehicleType === 'AUTO'
                          ? 'border-accent bg-nav-active-bg text-nav-active-text'
                          : 'border-line bg-surface text-ink hover:bg-subtle'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="font-bold text-xs">🛺 Shared Auto</span>
                        <span className="text-[11px] font-bold">Max 3</span>
                      </div>
                      <span className="text-xs text-muted block">₹{splitFor3} per person</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVehicleType('CAB')}
                      className={`min-h-[60px] p-3.5 rounded-btn border text-left transition-all duration-150 cursor-pointer ${
                        vehicleType === 'CAB'
                          ? 'border-accent bg-nav-active-bg text-nav-active-text'
                          : 'border-line bg-surface text-ink hover:bg-subtle'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="font-bold text-xs">🚕 Shared Cab</span>
                        <span className="text-[11px] font-bold">Max 4</span>
                      </div>
                      <span className="text-xs text-muted block">₹{splitFor4} per person</span>
                    </button>
                  </div>
                </div>

                {/* Accessible Women-Only Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={womenOnly}
                  aria-disabled={!canRequestWomenOnly}
                  disabled={!canRequestWomenOnly}
                  onClick={() => setWomenOnly(!womenOnly)}
                  className={`w-full min-h-[56px] p-3.5 rounded-btn border text-left transition-all duration-150 flex items-center justify-between ${
                    canRequestWomenOnly ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                  } ${
                    womenOnly
                      ? 'border-women-border bg-women-bg'
                      : 'border-line bg-page hover:bg-subtle'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-btn flex items-center justify-center ${
                        womenOnly ? 'bg-surface text-women-text border border-women-border' : 'bg-surface border border-line text-muted'
                      }`}
                    >
                      <Shield size={16} />
                    </div>
                    <div>
                      <div className={`text-xs font-bold ${womenOnly ? 'text-women-text' : 'text-ink'}`}>
                        Women-only ride
                      </div>
                      <div className="text-xs text-muted">
                        {canRequestWomenOnly
                          ? 'Match with RVITM female riders only'
                          : 'Set your gender to Female in your Profile tab to enable this option.'}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-all duration-150 shrink-0 ${
                      womenOnly ? 'bg-accent' : 'bg-line-strong'
                    }`}
                  >
                    <div
                      className={`bg-surface w-4 h-4 rounded-full shadow-card transition-transform duration-150 ${
                        womenOnly ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </button>

                {alertMsg && (
                  <div
                    role="alert"
                    className={`p-3 rounded-card text-xs font-medium flex items-center gap-2 border ${
                      alertMsg.type === 'error'
                        ? 'bg-danger-bg border-danger-border text-danger-text'
                        : 'bg-success-bg border-success-border text-success-text'
                    }`}
                  >
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{alertMsg.text}</span>
                  </div>
                )}

                <section
                  aria-label="AI Commute Forecast"
                  className="rounded-card border border-accent/20 bg-nav-active-bg p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-nav-active-text">AI Commute Forecast</h4>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        commuteForecast.demandLevel === 'PEAK_RUSH'
                          ? 'bg-danger-bg text-danger-text'
                          : commuteForecast.demandLevel === 'MODERATE'
                          ? 'bg-women-bg text-women-text'
                          : 'bg-success-bg text-success-text'
                      }`}
                    >
                      {commuteForecast.demandLevel === 'PEAK_RUSH'
                        ? 'Peak Rush'
                        : commuteForecast.demandLevel === 'MODERATE'
                        ? 'Moderate'
                        : 'Quiet'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] font-medium text-muted">Predicted Match Wait</div>
                      <div className="mt-0.5 text-sm font-extrabold text-ink">
                        ~{commuteForecast.expectedWaitMinutes.toFixed(1)} min match
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-muted">Fair Fare Estimate</div>
                      <div className="mt-0.5 text-sm font-extrabold text-ink">
                        Est. ₹{commuteForecast.fairFareInr} total (₹{commuteForecast.perStudentShare}/student)
                      </div>
                    </div>
                  </div>
                </section>

                <button
                  type="button"
                  onClick={handleMatchRide}
                  disabled={matchingLoading}
                  className="w-full min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center gap-2 shadow-card transition-all duration-150 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  {matchingLoading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Matching RVITM riders...</span>
                    </>
                  ) : (
                    <>
                      <span>Post &amp; match ride</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right Column: Live Map */}
            <div className="lg:col-span-7">
              <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-ink flex items-center gap-2">
                      <Navigation size={16} className="text-accent" />
                      <span>Route to RVITM</span>
                    </h3>
                    <p className="text-xs text-muted">
                      {selectedLocation.name} → Campus Gate
                    </p>
                  </div>

                  <a
                    href={`https://www.google.com/maps/dir/?api=1&origin=${selectedLocation.lat},${selectedLocation.lng}&destination=${DESTINATION_RVITM.lat},${DESTINATION_RVITM.lng}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 rounded-btn border border-line bg-surface hover:bg-nav-active-bg text-nav-active-text text-xs font-bold inline-flex items-center gap-1.5 transition-all duration-150 self-start sm:self-auto whitespace-nowrap shrink-0"
                  >
                    <Navigation size={13} />
                    <span>Open in Google Maps</span>
                    <ExternalLink size={12} />
                  </a>
                </div>

                <div className="h-[380px] lg:h-[460px] w-full rounded-card overflow-hidden border border-line">
                  <GoogleRouteMap
                    pickup={selectedLocation}
                    destination={DESTINATION_RVITM}
                    routeGeometry={distanceData?.routeGeometry}
                    distanceKm={distanceData?.distanceKm}
                    durationMin={distanceData?.durationMin}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MY RIDES */}
      {activeTab === 'my-rides' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                My rides
              </h1>
              <p className="text-sm text-muted mt-1">
                Active rides you have joined or lead, plus your previous ride history.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('post')}
              className="min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm inline-flex items-center gap-2 shadow-card transition-all duration-150 self-start sm:self-center whitespace-nowrap cursor-pointer"
            >
              <span>+ Post a ride</span>
            </button>
          </div>

          {poolsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <RideCardSkeleton />
              <RideCardSkeleton />
            </div>
          ) : myPools.length === 0 ? (
            <div className="bg-surface border border-line rounded-card p-8 sm:p-10 text-center shadow-card space-y-4">
              <div className="w-12 h-12 rounded-card bg-nav-active-bg text-accent mx-auto flex items-center justify-center">
                <Users size={22} />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-ink">
                  No active rides
                </h2>
                <p className="text-sm text-muted max-w-md mx-auto">
                  You haven&apos;t joined an active ride pool yet. Browse open rides or start one now. Your past rides are listed below.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('find')}
                  className="min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink font-bold text-sm transition-all duration-150 cursor-pointer"
                >
                  Find a ride
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('post')}
                  className="min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm transition-all duration-150 cursor-pointer"
                >
                  Post a ride
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myPools.map((pool) => {
                const isLead = pool.leadId === currentUser?.id
                const perPerson = estimatePerPersonFare(pool)
                return (
                  <article
                    key={pool.id}
                    className="bg-surface border border-line rounded-card p-5 shadow-card flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-muted">
                          {pool.hub.name} → RVITM
                        </p>
                        {isLead && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-btn bg-nav-active-bg text-nav-active-text shrink-0">
                            Lead
                          </span>
                        )}
                      </div>

                      <div className="text-2xl font-extrabold text-ink tabular-nums">
                        {formatDepartureTime(pool.expiresAt)}
                      </div>

                      <div className="space-y-1">
                        <div className="text-sm font-bold text-ink">
                          {pool.members.length} of {pool.maxSeats} seats filled
                        </div>
                        <div className="text-sm text-muted">
                          ₹{perPerson} per person · UPI split
                        </div>
                        {pool.vehicleNumber && (
                          <div className="text-xs font-bold text-nav-active-text pt-1">
                            Plate: {pool.vehicleNumber}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Link
                        href={`/pool/${pool.id}`}
                        className="flex-1 min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink font-bold text-sm flex items-center justify-center gap-1.5 transition-all duration-150"
                      >
                        <span>View details</span>
                        <ChevronRight size={16} />
                      </Link>
                      {pool.seatsAvailable > 0 && (
                        <ShareTripButton
                          poolId={pool.id}
                          pickupName={pool.hub.name}
                          destinationName={pool.destination.name}
                          seatsRemaining={pool.seatsAvailable}
                          vehicleType={pool.vehicleType === 'AUTO' ? 'Auto' : 'Cab'}
                          vehicleNumber={pool.vehicleNumber}
                          mode={pool.vehicleNumber ? 'SAFETY' : 'INVITE'}
                          variant="compact"
                        />
                      )}
                    </div>
                    <RideSafetyActions
                      pool={pool}
                      parentPhone={currentUser?.parentPhone}
                      onOpenProfile={() => setActiveTab('profile')}
                      formatRideDateTime={formatRideDateTime}
                    />
                  </article>
                )
              })}
            </div>
          )}

        </div>
      )}

      {/* TAB 4: RIDE HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                Ride History
              </h1>
              <p className="text-sm text-muted mt-1">
                Active and past rides you hosted or joined, newest first.
              </p>
            </div>
          </div>

          <section aria-labelledby="ride-history-heading" className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="ride-history-heading"
                  className="text-xl font-extrabold text-ink tracking-tight"
                >
                  All rides
                </h2>
                <p className="text-sm text-muted mt-1">
                  Completed, cancelled, active, and past rides.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchRideHistory()}
                aria-label="Refresh ride history"
                title="Refresh ride history"
                className="min-w-[44px] min-h-[44px] rounded-btn border border-line bg-surface hover:bg-subtle text-muted hover:text-ink flex items-center justify-center shadow-card transition-all duration-150 cursor-pointer shrink-0"
              >
                <RefreshCw size={16} className={historyLoading ? 'animate-spin text-accent' : ''} />
              </button>
            </div>

            {historyError && (
              <div
                role="alert"
                className="bg-danger-bg border border-danger-border text-danger-text rounded-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-card"
              >
                <div className="flex items-start gap-2.5 text-sm font-medium">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <span>{historyError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchRideHistory()}
                  className="min-h-[44px] px-4 rounded-btn border border-danger-border bg-surface text-danger-text text-xs font-bold hover:bg-subtle transition-all duration-150 shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {historyLoading && rideHistory.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <RideCardSkeleton />
                <RideCardSkeleton />
              </div>
            ) : historyError && rideHistory.length === 0 ? (
              <p className="bg-surface border border-line rounded-card p-5 text-sm text-muted shadow-card">
                Ride history could not be loaded and no browser-cached rides are available. Retry to fetch it from the server.
              </p>
            ) : rideHistory.length === 0 ? (
              <div className="bg-surface border border-line rounded-card p-8 text-center shadow-card space-y-3">
                <div className="w-12 h-12 rounded-card bg-nav-active-bg text-accent mx-auto flex items-center justify-center">
                  <History size={22} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-ink">No rides yet</h3>
                  <p className="text-sm text-muted">
                    Rides you host or join will appear here.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {rideHistory.map((ride) => {
                  const member = ride.members.find((item) => item.userId === currentUser?.id)
                  const status = ride.status.toUpperCase()
                  const isPast = new Date(ride.expiresAt).getTime() <= Date.now()
                  const statusLabel = status === 'COMPLETED'
                    ? 'Completed'
                    : status === 'CANCELLED'
                    ? 'Cancelled'
                    : isPast
                    ? 'Past'
                    : status === 'WAITING' || status === 'ACTIVE'
                    ? 'Active'
                    : status.charAt(0) + status.slice(1).toLowerCase()

                  return (
                    <article
                      key={ride.id}
                      className="bg-surface border border-line rounded-card p-5 shadow-card flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold text-ink">
                            {ride.hub.name} → {ride.destination.name}
                          </p>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-1 rounded-btn shrink-0 ${
                              status === 'COMPLETED'
                                ? 'bg-success-bg border border-success-border text-success-text'
                                : status === 'CANCELLED'
                                ? 'bg-danger-bg border border-danger-border text-danger-text'
                                : isPast
                                ? 'bg-subtle text-muted'
                                : 'bg-nav-active-bg border border-line text-nav-active-text'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-sm text-muted">
                          <Clock size={15} className="shrink-0" />
                          <time dateTime={ride.createdAt}>{formatRideDateTime(ride.createdAt)}</time>
                          <span aria-hidden="true">·</span>
                          <span>{ride.vehicleType === 'AUTO' ? 'Auto' : 'Cab'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ride.leadId === currentUser?.id ? 'You hosted' : 'You joined'}</span>
                        </div>

                        <div className="flex items-start gap-2 text-sm text-muted">
                          <Users size={15} className="shrink-0 mt-0.5" />
                          <span>
                            {ride.members.length > 0
                              ? ride.members.map((item) => item.user.name).join(', ')
                              : 'No co-riders recorded'}
                          </span>
                        </div>

                        <div className="border-t border-line pt-3 space-y-1 text-sm">
                          {ride.totalFare !== null ? (
                            <>
                              <div className="font-bold text-ink">
                                Total fare: ₹{ride.totalFare.toFixed(2)}
                              </div>
                              <div className="text-muted">
                                {member?.shareAmt !== null && member?.shareAmt !== undefined
                                  ? `Your share: ₹${member.shareAmt.toFixed(2)}`
                                  : 'Your fare share was not recorded'}
                                {ride.splitType ? ` · ${ride.splitType.toLowerCase()} split` : ''}
                              </div>
                            </>
                          ) : (
                            <div className="text-muted">Fare split was not recorded</div>
                          )}
                        </div>
                      </div>

                      <Link
                        href={`/pool/${ride.id}`}
                        className="w-full min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink font-bold text-sm flex items-center justify-center gap-1.5 transition-all duration-150"
                      >
                        <span>View ride details</span>
                        <ChevronRight size={16} />
                      </Link>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'profile' && currentUser && (
        <ProfilePanel
          currentUser={currentUser}
          onProfileUpdated={(user) => {
            setCurrentUser(user)
            if (user.gender !== 'FEMALE') setWomenOnly(false)
          }}
        />
      )}

      {/* TAB 5: UPI PAYMENTS */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                UPI payments
              </h1>
              <p className="text-sm text-muted mt-1">
                Direct peer-to-peer fare settlement. Zero commission or middleman fees.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-btn bg-success-bg border border-success-border text-success-text text-xs font-bold self-start sm:self-center">
              <CheckCircle2 size={14} />
              <span>0% platform fee</span>
            </span>
          </div>

          {/* Student UPI Profile Summary */}
          <div className="bg-surface border border-line rounded-card p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-muted uppercase tracking-wider">
                Your registered UPI ID
              </div>
              <div className="text-base font-extrabold text-ink mt-0.5">
                {currentUser?.defaultUpiId || 'Configured on verified student profile'}
              </div>
            </div>
            <div className="text-xs text-muted">
              Supports GPay, PhonePe, Paytm, and BHIM
            </div>
          </div>

          {poolsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <RideCardSkeleton />
              <RideCardSkeleton />
            </div>
          ) : myPools.length === 0 ? (
            <div className="bg-surface border border-line rounded-card p-8 sm:p-10 text-center shadow-card space-y-4">
              <div className="w-12 h-12 rounded-card bg-nav-active-bg text-accent mx-auto flex items-center justify-center">
                <QrCode size={22} />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-ink">
                  No rides yet, post the first one
                </h2>
                <p className="text-sm text-muted max-w-md mx-auto">
                  Join or post a ride first—your UPI split QR code and settlement tracker will appear right here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('find')}
                className="min-h-[44px] px-5 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm inline-flex items-center gap-2 shadow-card transition-all duration-150 cursor-pointer"
              >
                <span>Find a ride</span>
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myPools.map((pool) => {
                const myMember = pool.members.find((m) => m.userId === currentUser?.id)
                const leadMember = pool.members.find((m) => m.userId === pool.leadId)
                const isLead = pool.leadId === currentUser?.id
                const isPaid = myMember?.status === 'PAID'
                const leadUpi =
                  pool.lead?.defaultUpiId ||
                  leadMember?.user?.defaultUpiId ||
                  'campus.autosync@okaxis'
                const leadName = pool.lead?.name || leadMember?.user?.name || 'Ride Lead'
                const share =
                  myMember?.shareAmt ||
                  (pool.totalFare
                    ? Math.round((pool.totalFare / Math.max(1, pool.members.length)) * 100) / 100
                    : null)
                const upiDeepLink = share
                  ? buildUpiDeepLink(leadUpi, leadName, share, pool.id)
                  : null

                return (
                  <article
                    key={`pay-${pool.id}`}
                    className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
                      <div>
                        <p className="text-xs font-medium text-muted">
                          {pool.hub.name} → RVITM
                        </p>
                        <h3 className="text-base font-extrabold text-ink mt-0.5">
                          {pool.totalFare ? `Total fare: ₹${pool.totalFare}` : 'Fare split pending'}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-btn ${
                          isPaid || isLead
                            ? 'bg-success-bg border border-success-border text-success-text'
                            : 'bg-warning-bg border border-warning-border text-warning-text'
                        }`}
                      >
                        {isLead ? 'Ride Lead' : isPaid ? 'Paid' : 'Pending'}
                      </span>
                    </div>

                    {upiDeepLink && share ? (
                      <div className="flex flex-col items-center gap-3 py-1">
                        <div className="text-center">
                          <span className="text-xs text-muted block">Your UPI share</span>
                          <span className="text-2xl font-extrabold text-ink">
                            ₹{share.toFixed(2)}
                          </span>
                          <span className="text-xs text-muted block mt-0.5">
                            Pay to {leadName} ({leadUpi})
                          </span>
                        </div>

                        {!isLead && <UpiQrCode value={upiDeepLink} size={130} />}

                        <div className="w-full flex flex-col sm:flex-row gap-2">
                          {!isLead && (
                            <a
                              href={upiDeepLink}
                              className="flex-1 min-h-[44px] px-4 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm flex items-center justify-center transition-all duration-150"
                            >
                              Open UPI App
                            </a>
                          )}
                          <Link
                            href={`/pool/${pool.id}`}
                            className="flex-1 min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink font-bold text-sm flex items-center justify-center transition-all duration-150"
                          >
                            Manage in ride room
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-xs text-muted">
                          {isLead
                            ? 'Enter the driver fare inside the ride room to generate UPI QR codes for your co-riders.'
                            : 'Waiting for the Ride Lead to enter the driver fare inside the ride room.'}
                        </p>
                        <Link
                          href={`/pool/${pool.id}`}
                          className="w-full min-h-[44px] px-4 rounded-btn border border-line bg-surface hover:bg-subtle text-ink font-bold text-sm flex items-center justify-center gap-1.5 transition-all duration-150"
                        >
                          <span>Open ride &amp; UPI split</span>
                          <ChevronRight size={16} />
                        </Link>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}
    </AppShell>
  )
}

export default function RVITMDashboard() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-page p-6 sm:p-10 space-y-6 animate-pulse">
          <div className="h-8 w-56 bg-subtle rounded-btn" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <RideCardSkeleton />
            <RideCardSkeleton />
            <RideCardSkeleton />
          </div>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  )
}
