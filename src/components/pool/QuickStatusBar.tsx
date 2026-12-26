const QUICK_STATUS_OPTIONS = [
  'At Gate 2',
  'Spotted an auto',
  '2 mins away',
  'In auto now',
  'Reached campus'
]

export default function QuickStatusBar({
  myStatus,
  sendingStatus,
  onSendStatus,
}: {
  myStatus: string
  sendingStatus: boolean
  onSendStatus: (status: string) => void
}) {
  return (
    <div className="bg-surface border border-line rounded-card p-5 shadow-card space-y-3">
      <span className="text-sm font-extrabold text-ink block">
        Quick status for co-riders
      </span>
      <div className="flex flex-wrap gap-2">
        {QUICK_STATUS_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onSendStatus(opt)}
            disabled={sendingStatus}
            className={`min-h-[44px] text-xs px-3.5 rounded-btn border transition-all duration-150 cursor-pointer ${
              myStatus === opt
                ? 'border-accent bg-accent text-accent-contrast font-bold'
                : 'border-line bg-page text-ink hover:bg-subtle font-medium'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  )
}