import {
  Ban,
  Check,
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  PauseCircle,
  RotateCcw,
  Truck,
  XCircle,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { formatDate } from "@/lib/format"
import { STATUS_LABELS, type OrderStatus } from "@/components/storefront/status-badge"

export interface TimelineEntry {
  status: OrderStatus
  changedAt: Date | string
  note: string | null
}

const ICONS: Record<OrderStatus, typeof Check> = {
  placed: Check,
  confirmed: Check,
  shipped: Truck,
  delivered: CheckCircle2,
  cancelled: XCircle,
  refunded: IndianRupee,
  payment_failed: Ban,
  on_hold: PauseCircle,
  return_requested: RotateCcw,
  return_picked_up: Truck,
  returned: CheckCircle2,
}

// Colour treatment per status — cancelled/payment_failed read as errors,
// on_hold as a caution/pause, refunded as its own (money-adjacent) accent,
// everything else as normal progress.
const TONE: Record<OrderStatus, string> = {
  placed: "border-primary bg-primary text-primary-foreground",
  confirmed: "border-primary bg-primary text-primary-foreground",
  shipped: "border-primary bg-primary text-primary-foreground",
  delivered: "border-success bg-success text-success-foreground",
  return_picked_up: "border-primary bg-primary text-primary-foreground",
  returned: "border-success bg-success text-success-foreground",
  return_requested: "border-secondary bg-secondary text-secondary-foreground",
  on_hold: "border-amber-500 bg-amber-500 text-white",
  cancelled: "border-destructive bg-destructive text-destructive-foreground",
  payment_failed: "border-destructive bg-destructive text-destructive-foreground",
  refunded: "border-emerald-600 bg-emerald-600 text-white",
}

export function OrderStatusTimeline({
  timeline,
  trackingUrl,
}: {
  timeline: TimelineEntry[]
  trackingUrl?: string | null
}) {
  if (timeline.length === 0) {
    return <p className="text-sm text-muted-foreground">No status updates yet.</p>
  }

  // Most recent first — the current state should be the first thing read,
  // not the last.
  const reversed = [...timeline].reverse()

  return (
    <ol className="space-y-0">
      {reversed.map((entry, i) => {
        const isCurrent = i === 0
        const isLast = i === reversed.length - 1
        const Icon = ICONS[entry.status]
        const isRefund = entry.status === "refunded"

        return (
          <li key={i} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  "flex shrink-0 items-center justify-center rounded-full border-2",
                  isCurrent ? "size-8" : "size-6",
                  TONE[entry.status],
                )}
              >
                <Icon className={isCurrent ? "size-4" : "size-3"} />
              </div>
              {!isLast && <div className="w-0.5 flex-1 bg-border" />}
            </div>

            <div className={cn("min-w-0 flex-1", !isLast && "pb-5")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("text-sm", isCurrent ? "font-semibold" : "font-medium")}>
                  {STATUS_LABELS[entry.status]}
                </span>
                {isCurrent ? (
                  <span className="text-[10px] tracking-wide text-muted-foreground uppercase">
                    Current
                  </span>
                ) : null}
              </div>
              <span className="text-xs text-muted-foreground">{formatDate(entry.changedAt)}</span>

              {entry.note ? (
                <p
                  className={cn(
                    "mt-1 text-xs text-muted-foreground",
                    isRefund && "rounded-md bg-muted p-2",
                  )}
                >
                  {entry.note}
                </p>
              ) : null}

              {entry.status === "shipped" && trackingUrl ? (
                <a
                  href={trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs text-primary underline underline-offset-4"
                >
                  Track package <ExternalLink className="size-3" />
                </a>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
