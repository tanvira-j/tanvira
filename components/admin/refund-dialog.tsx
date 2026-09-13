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
import { formatOrderNumber, formatRupees } from "@/lib/format"
import { useRefundOrder } from "@/lib/orders/queries"

export function RefundDialog({
  order,
  onOpenChange,
  onRefunded,
}: {
  order: { id: string; orderSeq: number; total: number } | null
  onOpenChange: (open: boolean) => void
  onRefunded: () => void
}) {
  const [amount, setAmount] = useState("")
  const refundOrder = useRefundOrder()

  function handleOpenChange(open: boolean) {
    if (!open) setAmount("")
    onOpenChange(open)
  }

  function handleSubmit() {
    if (!order) return
    const rupees = amount.trim() ? Number(amount) : undefined
    refundOrder.mutate(
      { orderId: order.id, amount: rupees ? Math.round(rupees * 100) : undefined },
      {
        onSuccess: () => {
          toast.success(`Refund initiated for order ${formatOrderNumber(order.orderSeq)}.`)
          setAmount("")
          onRefunded()
        },
        onError: (err) => toast.error(err.message),
      },
    )
  }

  return (
    <Dialog open={order !== null} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund order {order ? formatOrderNumber(order.orderSeq) : ""}</DialogTitle>
          <DialogDescription>
            Initiates a Cashfree refund. Leave the amount blank to refund the full remaining
            balance{order ? ` (${formatRupees(order.total)})` : ""}. The order stays at its
            current status until Cashfree confirms the refund.
          </DialogDescription>
        </DialogHeader>

        <Input
          type="number"
          min={0}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Full remaining balance"
        />

        <DialogFooter>
          <Button onClick={handleSubmit} disabled={refundOrder.isPending}>
            {refundOrder.isPending ? "Refunding…" : "Initiate refund"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
