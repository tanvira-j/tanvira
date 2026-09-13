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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { STATUS_LABELS, type OrderStatus } from "@/components/storefront/status-badge"
import { formatOrderNumber } from "@/lib/format"
import { useUpdateOrderStatus } from "@/lib/orders/queries"

const ALL_STATUSES = Object.keys(STATUS_LABELS) as OrderStatus[]

export function OrderStatusDialog({
  order,
  onOpenChange,
  onUpdated,
}: {
  order: { id: string; orderSeq: number; status: OrderStatus } | null
  onOpenChange: (open: boolean) => void
  onUpdated: () => void
}) {
  const [status, setStatus] = useState<OrderStatus | "">("")
  const [note, setNote] = useState("")
  const updateStatus = useUpdateOrderStatus()

  function handleOpenChange(open: boolean) {
    if (!open) {
      setStatus("")
      setNote("")
    }
    onOpenChange(open)
  }

  function handleSubmit() {
    if (!order || !status) return
    updateStatus.mutate(
      { orderId: order.id, status, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`Order ${formatOrderNumber(order.orderSeq)} updated to ${STATUS_LABELS[status]}.`)
          setStatus("")
          setNote("")
          onUpdated()
        },
        onError: (err) => toast.error(err.message),
      },
    )
  }

  return (
    <Dialog open={order !== null} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update status — {order ? formatOrderNumber(order.orderSeq) : ""}</DialogTitle>
          <DialogDescription>
            Free-form override — any status, with an optional note explaining why (e.g. a
            payment dispute, refund initiated, or a manual hold).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Select value={status} onValueChange={(v) => setStatus(v as OrderStatus)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a status" />
            </SelectTrigger>
            <SelectContent>
              {ALL_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note — shown on the order timeline"
            rows={3}
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>

        <DialogFooter>
          <Button onClick={handleSubmit} disabled={updateStatus.isPending || !status}>
            {updateStatus.isPending ? "Updating…" : "Update status"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
