"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { formatOrderNumber } from "@/lib/format"
import { useSchedulePickup, useScheduleReturnPickup } from "@/lib/orders/queries"

function tomorrow(): string {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return date.toISOString().slice(0, 10)
}

// Reused for both the forward pickup (confirmed -> shipped) and the reverse
// pickup (return_requested -> return_picked_up) — same shape, different
// endpoint and success copy.
export function SchedulePickupDialog({
  order,
  mode,
  onOpenChange,
  onScheduled,
}: {
  order: { id: string; orderSeq: number } | null
  mode: "pickup" | "return-pickup"
  onOpenChange: (open: boolean) => void
  onScheduled: () => void
}) {
  const [pickupDate, setPickupDate] = useState(tomorrow())
  const schedulePickup = useSchedulePickup()
  const scheduleReturnPickup = useScheduleReturnPickup()
  const mutation = mode === "pickup" ? schedulePickup : scheduleReturnPickup

  function handleSubmit() {
    if (!order) return
    mutation.mutate(
      { orderId: order.id, pickupDate },
      {
        onSuccess: () => {
          toast.success(
            mode === "pickup"
              ? `Pickup scheduled for order ${formatOrderNumber(order.orderSeq)}.`
              : `Return pickup scheduled for order ${formatOrderNumber(order.orderSeq)}.`,
          )
          onScheduled()
        },
        onError: (err) => toast.error(err.message),
      },
    )
  }

  return (
    <Dialog open={order !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === "pickup" ? "Schedule pickup" : "Schedule return pickup"} —{" "}
            {order ? formatOrderNumber(order.orderSeq) : ""}
          </DialogTitle>
          <DialogDescription>
            Calls Delhivery to {mode === "pickup" ? "create the shipment and " : ""}schedule a
            {mode === "pickup" ? " forward" : " reverse"} pickup on the selected date.
          </DialogDescription>
        </DialogHeader>

        <Input
          type="date"
          value={pickupDate}
          onChange={(e) => setPickupDate(e.target.value)}
        />

        <DialogFooter>
          <Button onClick={handleSubmit} disabled={mutation.isPending || !pickupDate}>
            {mutation.isPending ? "Scheduling…" : "Schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
