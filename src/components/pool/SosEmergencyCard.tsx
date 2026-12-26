import { Shield, ShieldAlert } from 'lucide-react'
import ShareTripButton from '@/components/ShareTripButton'
import type { Pool } from '@/types'

export default function SosEmergencyCard({
  pool,
  onTriggerSOS,
  copyFeedback,
}: {
  pool: Pool
  onTriggerSOS: () => void
  copyFeedback: string | null
}) {
  return (
    <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4">
      <span className="text-sm font-extrabold text-ink flex items-center gap-2">
        <Shield size={16} className="text-danger-text" />
        <span>Ride safety</span>
      </span>

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <div className="min-h-[44px] flex items-center justify-center">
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
        </div>

        <button
          type="button"
          onClick={onTriggerSOS}
          className="min-h-[44px] rounded-btn bg-danger-solid hover:bg-danger-solid-hover text-accent-contrast text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer"
        >
          <ShieldAlert size={15} />
          <span>1-Tap SOS</span>
        </button>
      </div>

      {copyFeedback && (
        <div
          role="status"
          className="p-2.5 bg-success-bg border border-success-border text-success-text rounded-btn text-xs text-center font-bold"
        >
          {copyFeedback}
        </div>
      )}
    </div>
  )
}