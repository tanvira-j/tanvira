"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { MoreHorizontal } from "lucide-react"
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge, type OrderStatus } from "@/components/storefront/status-badge"
import { OrderStatusDialog } from "@/components/admin/order-status-dialog"
import { SchedulePickupDialog } from "@/components/admin/schedule-pickup-dialog"
import { RefundDialog } from "@/components/admin/refund-dialog"
import { formatDate, formatOrderNumber, formatRupees } from "@/lib/format"
import { useShipOrder } from "@/lib/orders/queries"

type OrderRow = {
  id: string
  orderSeq: number
  status: OrderStatus
  total: number
  trackingUrl: string | null
  waybillNumber: string | null
  cashfreePaymentId: string | null
  createdAt: Date
  customerName: string
  customerEmail: string
}

export function OrdersTable({ orders }: { orders: OrderRow[] }) {
  const router = useRouter()
  const [shippingOrder, setShippingOrder] = useState<OrderRow | null>(null)
  const [statusOrder, setStatusOrder] = useState<OrderRow | null>(null)
  const [pickupOrder, setPickupOrder] = useState<OrderRow | null>(null)
  const [returnPickupOrder, setReturnPickupOrder] = useState<OrderRow | null>(null)
  const [refundingOrder, setRefundingOrder] = useState<OrderRow | null>(null)

  function refresh() {
    setShippingOrder(null)
    setStatusOrder(null)
    setPickupOrder(null)
    setReturnPickupOrder(null)
    setRefundingOrder(null)
    router.refresh()
  }

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell className="font-mono text-xs">
                  <Link
                    href={`/orders/${order.orderSeq}`}
                    target="_blank"
                    className="underline underline-offset-4"
                  >
                    {formatOrderNumber(order.orderSeq)}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="text-sm font-medium">{order.customerName}</div>
                  <div className="text-xs text-muted-foreground">{order.customerEmail}</div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {formatDate(order.createdAt)}
                </TableCell>
                <TableCell className="text-sm">{formatRupees(order.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={order.status} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    {order.status === "confirmed" ? (
                      <Button size="sm" variant="outline" onClick={() => setShippingOrder(order)}>
                        Ship
                      </Button>
                    ) : null}
                    {order.status === "confirmed" ? (
                      <Button size="sm" onClick={() => setPickupOrder(order)}>
                        Schedule pickup
                      </Button>
                    ) : null}
                    {order.status === "return_requested" ? (
                      <Button size="sm" onClick={() => setReturnPickupOrder(order)}>
                        Schedule return pickup
                      </Button>
                    ) : null}

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="ghost" aria-label="More actions">
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setStatusOrder(order)}>
                          Update status
                        </DropdownMenuItem>
                        {order.cashfreePaymentId ? (
                          <DropdownMenuItem onSelect={() => setRefundingOrder(order)}>
                            Refund
                          </DropdownMenuItem>
                        ) : null}
                        {order.trackingUrl ? (
                          <DropdownMenuItem asChild>
                            <a href={order.trackingUrl} target="_blank" rel="noreferrer">
                              Tracking link
                            </a>
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem asChild>
                          <Link href={`/orders/${order.orderSeq}`} target="_blank">
                            View full timeline
                          </Link>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ShipOrderDialog
        order={shippingOrder}
        onOpenChange={(open) => !open && setShippingOrder(null)}
        onShipped={refresh}
      />
      <OrderStatusDialog
        order={statusOrder}
        onOpenChange={(open) => !open && setStatusOrder(null)}
        onUpdated={refresh}
      />
      <SchedulePickupDialog
        order={pickupOrder}
        mode="pickup"
        onOpenChange={(open) => !open && setPickupOrder(null)}
        onScheduled={refresh}
      />
      <SchedulePickupDialog
        order={returnPickupOrder}
        mode="return-pickup"
        onOpenChange={(open) => !open && setReturnPickupOrder(null)}
        onScheduled={refresh}
      />
      <RefundDialog
        order={refundingOrder}
        onOpenChange={(open) => !open && setRefundingOrder(null)}
        onRefunded={refresh}
      />
    </>
  )
}

function ShipOrderDialog({
  order,
  onOpenChange,
  onShipped,
}: {
  order: OrderRow | null
  onOpenChange: (open: boolean) => void
  onShipped: () => void
}) {
  const [trackingUrl, setTrackingUrl] = useState("")
  const shipOrder = useShipOrder()

  function handleSubmit() {
    if (!order) return
    shipOrder.mutate(
      { orderId: order.id, trackingUrl: trackingUrl.trim() },
      {
        onSuccess: () => {
          toast.success(`Order ${formatOrderNumber(order.orderSeq)} marked as shipped.`)
          setTrackingUrl("")
          onShipped()
        },
        onError: (err) => toast.error(err.message),
      },
    )
  }

  return (
    <Dialog open={order !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ship order {order ? formatOrderNumber(order.orderSeq) : ""}</DialogTitle>
          <DialogDescription>
            A tracking URL is required — it&apos;s shown to the customer on their order status
            page.
          </DialogDescription>
        </DialogHeader>

        <Input
          type="url"
          value={trackingUrl}
          onChange={(e) => setTrackingUrl(e.target.value)}
          placeholder="https://track.example.com/AWB1234"
          autoFocus
        />

        <DialogFooter>
          <Button
            onClick={handleSubmit}
            disabled={shipOrder.isPending || trackingUrl.trim().length === 0}
          >
            {shipOrder.isPending ? "Shipping…" : "Mark as shipped"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
