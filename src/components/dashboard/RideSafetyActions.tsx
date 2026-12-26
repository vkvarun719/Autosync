import { MessageCircle, Phone } from 'lucide-react'
import type { Pool } from '@/types'

function getWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
  return digits
}

export default function RideSafetyActions({
  pool,
  parentPhone,
  onOpenProfile,
  formatRideDateTime,
}: {
  pool: Pool
  parentPhone?: string | null
  onOpenProfile: () => void
  formatRideDateTime: (dateIso: string) => string
}) {
  if (!parentPhone) {
    return (
      <button
        type="button"
        onClick={onOpenProfile}
        className="w-full min-h-[44px] px-3 rounded-btn border border-line bg-page hover:bg-subtle text-nav-active-text font-bold text-xs transition-all duration-150"
      >
        Add parent contact in Profile
      </button>
    )
  }

  const rideLink = typeof window === 'undefined' ? '' : `${window.location.origin}/pool/${pool.id}`
  const message = `My AutoSync ride: ${pool.hub.name} to ${pool.destination.name}, ${formatRideDateTime(pool.createdAt)}. Track ride details: ${rideLink}`

  return (
    <div className="grid grid-cols-2 gap-2">
      <a
        href={`tel:${parentPhone}`}
        className="min-h-[44px] px-2 rounded-btn border border-line bg-page hover:bg-subtle text-ink font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-150"
      >
        <Phone size={14} />
        <span>Call Parent</span>
      </a>
      <a
        href={`https://wa.me/${getWhatsAppNumber(parentPhone)}?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="min-h-[44px] px-2 rounded-btn border border-line bg-page hover:bg-subtle text-ink font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-150"
      >
        <MessageCircle size={14} />
        <span>Share on WhatsApp</span>
      </a>
    </div>
  )
}