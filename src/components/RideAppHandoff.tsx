'use client'

import { useEffect, useState } from 'react'
import { CarFront, Copy, Smartphone } from 'lucide-react'

type RideAppHandoffProps = {
  pickupName: string
  pickupLat: number
  pickupLng: number
  dropName: string
  dropLat: number
  dropLng: number
}

export default function RideAppHandoff({
  pickupName,
  pickupLat,
  pickupLng,
  dropName,
  dropLat,
  dropLng,
}: RideAppHandoffProps) {
  const [feedback, setFeedback] = useState<'copied' | 'error' | null>(null)

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), 3000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const uberUrl = `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${pickupLat}&pickup[longitude]=${pickupLng}&pickup[nickname]=${encodeURIComponent(pickupName)}&dropoff[latitude]=${dropLat}&dropoff[longitude]=${dropLng}&dropoff[nickname]=${encodeURIComponent(dropName)}`
  const olaUrl = `https://olacabs.com/?pickup_lat=${pickupLat}&lng=${pickupLng}&drop_lat=${dropLat}&drop_lng=${dropLng}&category=auto`

  const handleNammaYatri = async () => {
    const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
    const appUrl = isAndroid
      ? 'intent://#Intent;scheme=nammayatri;package=in.juspay.nammayatri;end'
      : 'https://nammayatri.in'

    window.open(appUrl, '_blank', 'noopener,noreferrer')

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable')
      }
      await navigator.clipboard.writeText(dropName)
      setFeedback('copied')
    } catch {
      setFeedback('error')
    }
  }

  const bookingButtonClass =
    'min-h-[44px] px-3 rounded-btn border border-line bg-page hover:bg-subtle text-ink text-xs font-bold inline-flex items-center justify-center gap-2 transition-all duration-150'

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <a
          href={uberUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={bookingButtonClass}
        >
          <CarFront size={15} className="text-accent" />
          <span>Uber</span>
        </a>
        <a
          href={olaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={bookingButtonClass}
        >
          <CarFront size={15} className="text-accent" />
          <span>Ola</span>
        </a>
        <button
          type="button"
          onClick={handleNammaYatri}
          className={bookingButtonClass}
        >
          <Smartphone size={15} className="text-accent" />
          <span>Namma Yatri</span>
        </button>
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        1 rider books 1 auto for the group, then enters the final fare below to split via UPI QR.
      </p>

      {feedback && (
        <p
          role={feedback === 'error' ? 'alert' : 'status'}
          className={`inline-flex items-center gap-1.5 rounded-btn border px-2.5 py-1.5 text-xs font-bold ${
            feedback === 'copied'
              ? 'border-success-border bg-success-bg text-success-text'
              : 'border-danger-border bg-danger-bg text-danger-text'
          }`}
        >
          {feedback === 'copied' ? (
            <>
              <Copy size={13} />
              Destination copied — paste in Namma Yatri!
            </>
          ) : (
            'Could not copy destination. Please copy it manually.'
          )}
        </p>
      )}
    </div>
  )
}
