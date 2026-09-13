import { cn } from "@/lib/utils"

export type OrderStatus =
  | "placed"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded"
  | "payment_failed"
  | "on_hold"
  | "return_requested"
  | "return_picked_up"
  | "returned"

export const STATUS_STYLES: Record<OrderStatus, string> = {
  placed: "bg-muted text-foreground",
  confirmed: "bg-secondary text-secondary-foreground",
  shipped: "bg-primary text-primary-foreground",
  delivered: "bg-success text-success-foreground",
  cancelled: "bg-destructive text-primary-foreground",
  refunded: "bg-muted-foreground text-primary-foreground",
  payment_failed: "bg-destructive text-primary-foreground",
  on_hold: "bg-amber-500 text-primary-foreground",
  return_requested: "bg-secondary text-secondary-foreground",
  return_picked_up: "bg-secondary text-secondary-foreground",
  returned: "bg-muted-foreground text-primary-foreground",
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  shipped: "In transit",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
  payment_failed: "Payment failed",
  on_hold: "On hold",
  return_requested: "Return requested",
  return_picked_up: "Return picked up",
  returned: "Returned",
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium tracking-wide",
        STATUS_STYLES[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  )
}
