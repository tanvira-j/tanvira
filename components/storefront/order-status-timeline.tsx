import { Check } from "lucide-react"

import { cn } from "@/lib/utils"
import { formatDate } from "@/lib/format"
import { STATUS_LABELS, type OrderStatus } from "@/components/storefront/status-badge"

const HAPPY_PATH: OrderStatus[] = ["placed", "confirmed", "shipped", "delivered"]

export interface TimelineEntry {
  status: OrderStatus
  changedAt: Date | string
  note: string | null
}

export function OrderStatusTimeline({
  status,
  timeline,
}: {
  status: OrderStatus
  timeline: TimelineEntry[]
}) {
  // Latest entry per status — an admin override or on_hold can revisit a
  // status more than once, so the happy-path bar shows the most recent time.
  const latestByStatus = new Map<OrderStatus, TimelineEntry>()
  for (const entry of timeline) {
    latestByStatus.set(entry.status, entry)
  }

  const currentIndex = HAPPY_PATH.indexOf(status)
  const extraEvents = timeline.filter((entry) => !HAPPY_PATH.includes(entry.status))

  return (
    <div className="space-y-6">
      <ol className="flex items-center" aria-label="Order status">
        {HAPPY_PATH.map((step, i) => {
          const entry = latestByStatus.get(step)
          const done = currentIndex >= 0 ? i <= currentIndex : !!entry
          const isLast = i === HAPPY_PATH.length - 1

          return (
            <li key={step} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border-2 text-xs font-medium transition-colors duration-200",
                    done
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground",
                  )}
                  aria-current={i === currentIndex ? "step" : undefined}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </div>
                <span
                  className={cn(
                    "text-[11px] capitalize",
                    done ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {step}
                </span>
                {entry ? (
                  <span className="text-[10px] text-muted-foreground">
                    {formatDate(entry.changedAt)}
                  </span>
                ) : null}
              </div>
              {!isLast && (
                <div
                  className={cn(
                    "mx-2 h-0.5 flex-1 transition-colors duration-200",
                    i < currentIndex ? "bg-primary" : "bg-border",
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>

      {extraEvents.length > 0 ? (
        <ul className="space-y-2 border-t border-border pt-4 text-sm">
          {extraEvents.map((entry, i) => (
            <li key={i} className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between">
                <span className="font-medium">{STATUS_LABELS[entry.status]}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDate(entry.changedAt)}
                </span>
              </div>
              {entry.note ? (
                <span className="text-xs text-muted-foreground">{entry.note}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
