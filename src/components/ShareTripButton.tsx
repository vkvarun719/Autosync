'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, MessageCircle, Send, Share2 } from 'lucide-react'

type ShareTripButtonProps = {
  poolId: string
  pickupName: string
  destinationName: string
  seatsRemaining: number
  vehicleType: string
  vehicleNumber?: string | null
  mode: 'INVITE' | 'SAFETY'
  variant?: 'default' | 'compact'
}

export default function ShareTripButton({
  poolId,
  pickupName,
  destinationName,
  seatsRemaining,
  vehicleType,
  vehicleNumber,
  mode,
  variant = 'default',
}: ShareTripButtonProps) {
  const [poolUrl, setPoolUrl] = useState('')
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [feedback, setFeedback] = useState<'copied' | 'error' | null>(null)

  useEffect(() => {
    setPoolUrl(`${window.location.origin}/pool/${poolId}`)
  }, [poolId])

  const getPoolUrl = () => `${window.location.origin}/pool/${poolId}`
  const isSafetyShare = mode === 'SAFETY' || Boolean(vehicleNumber)
  const shareText = (url: string) =>
    isSafetyShare
      ? `🛡️ AutoSync Trip Update: Boarded ${vehicleType} (${vehicleNumber || 'Plate pending'}) from ${pickupName} to ${destinationName}. Track/Join pool: ${url}`
      : `🛺 AutoSync Pool: ${pickupName} → ${destinationName} (${vehicleType}). ${seatsRemaining} seat(s) left! Join now: ${url}`

  const handleShare = async () => {
    const url = getPoolUrl()
    setPoolUrl(url)

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'AutoSync Campus Pool',
          text: shareText(url),
          url,
        })
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
        setFeedback('error')
        setOptionsOpen(true)
      }
      return
    }

    setOptionsOpen((open) => !open)
  }

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable')
      }
      const url = getPoolUrl()
      setPoolUrl(url)
      await navigator.clipboard.writeText(shareText(url))
      setFeedback('copied')
      window.setTimeout(() => setFeedback(null), 2000)
    } catch {
      setFeedback('error')
      window.setTimeout(() => setFeedback(null), 2000)
    }
  }

  const url = poolUrl
  const message = url ? shareText(url) : ''
  const whatsappUrl = message ? `https://wa.me/?text=${encodeURIComponent(message)}` : undefined
  const telegramUrl = message
    ? `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`
    : undefined
  const buttonClass =
    variant === 'compact'
      ? 'min-h-[40px] px-3 rounded-btn border border-line bg-surface hover:bg-subtle text-ink text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all duration-150'
      : 'min-h-[44px] px-3 rounded-btn border border-line bg-surface hover:bg-subtle text-ink text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all duration-150'

  return (
    <div className="relative inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={handleShare} className={buttonClass}>
        <Share2 size={14} className="text-accent" />
        <span>Share</span>
      </button>
      <button
        type="button"
        onClick={() => setOptionsOpen((open) => !open)}
        aria-expanded={optionsOpen}
        aria-controls={`share-options-${poolId}`}
        aria-label="More options"
        title="More options"
        className="min-h-[40px] px-2.5 rounded-btn text-muted hover:bg-subtle hover:text-ink text-xs font-semibold transition-all duration-150"
      >
        {variant === 'compact' ? 'More' : 'More options'}
      </button>

      {optionsOpen && (
        <div
          id={`share-options-${poolId}`}
          className="absolute top-full left-0 z-20 mt-2 min-w-52 rounded-card border border-line bg-surface p-2 shadow-card"
        >
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-2.5 rounded-btn text-ink hover:bg-subtle text-xs font-semibold flex items-center gap-2"
          >
            <MessageCircle size={15} className="text-accent" />
            WhatsApp
          </a>
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-2.5 rounded-btn text-ink hover:bg-subtle text-xs font-semibold flex items-center gap-2"
          >
            <Send size={15} className="text-accent" />
            Telegram
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="w-full min-h-[40px] px-2.5 rounded-btn text-ink hover:bg-subtle text-xs font-semibold flex items-center gap-2"
          >
            {feedback === 'copied' ? (
              <Check size={15} className="text-success-text" />
            ) : (
              <Copy size={15} className="text-accent" />
            )}
            {feedback === 'copied'
              ? 'Copied!'
              : `Copy ${isSafetyShare ? 'Safety Details' : 'Invite'}`}
          </button>
          {feedback === 'error' && (
            <p role="alert" className="px-2.5 pt-1 text-[11px] text-danger-text">
              Could not share or copy. Please try another option.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
