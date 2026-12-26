export default function RideCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="bg-surface border border-line rounded-card p-5 shadow-card space-y-4 animate-pulse"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="h-3.5 w-36 bg-subtle rounded-btn" />
        <div className="h-5 w-14 bg-subtle rounded-btn" />
      </div>
      <div className="space-y-1.5">
        <div className="h-8 w-28 bg-subtle rounded-btn" />
        <div className="h-3 w-24 bg-subtle rounded-btn" />
      </div>
      <div className="space-y-2 pt-1">
        <div className="h-4 w-32 bg-subtle rounded-btn" />
        <div className="h-2 w-full bg-subtle rounded-full" />
        <div className="h-4 w-40 bg-subtle rounded-btn" />
      </div>
      <div className="h-11 w-full bg-subtle rounded-btn" />
    </div>
  )
}