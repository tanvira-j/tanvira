import { randomUUID } from "node:crypto"

import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"

import { db } from "@/db"
import { orderStatusHistory, orders } from "@/db/schema"
import { apiError } from "@/lib/api-response"
import { formatRupees } from "@/lib/format"
import { isAdminRequest } from "@/lib/orders/admin-auth"
import { createCashfreeRefund } from "@/lib/payments/cashfree"
import { refundOrderSchema } from "@/lib/validations/order"

// Initiates a Cashfree refund; does NOT flip orders.status itself — the
// existing REFUND_STATUS_WEBHOOK (app/api/webhooks/cashfree/route.ts) is the
// single source of truth for setting status: "refunded" once Cashfree
// confirms. See PLAN.md § 7.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest(request))) {
    return apiError(401, "unauthorized", "Missing or invalid admin credentials.")
  }

  const parsed = refundOrderSchema.safeParse(await request.json())
  if (!parsed.success) {
    return apiError(400, "validation_error", parsed.error.issues[0]?.message ?? "Invalid input.")
  }

  const { id } = await params
  const [order] = await db.select().from(orders).where(eq(orders.id, id))
  if (!order) {
    return apiError(404, "not_found", "No order found with that ID.")
  }

  // Guards against refunding an order that never actually completed payment.
  if (!order.cashfreeOrderId || !order.cashfreePaymentId) {
    return apiError(
      409,
      "payment_not_captured",
      "This order has no captured payment to refund (cashfreeOrderId/cashfreePaymentId missing).",
    )
  }

  const remaining = order.total - (order.refundedAmount ?? 0)
  const amountInPaise = parsed.data.amount ?? remaining
  if (amountInPaise > remaining) {
    return apiError(
      400,
      "amount_exceeds_balance",
      `Refund amount exceeds the remaining balance of ${formatRupees(remaining)}.`,
    )
  }

  const refundId = `refund_${randomUUID()}`
  try {
    await createCashfreeRefund({
      cashfreeOrderId: order.cashfreeOrderId,
      refundId,
      amountInPaise,
      note: `Refund initiated by admin for order ${order.id}`,
    })
  } catch (err) {
    return apiError(
      502,
      "payment_provider_error",
      err instanceof Error ? err.message : "Cashfree refund request failed.",
    )
  }

  await db.insert(orderStatusHistory).values({
    orderId: order.id,
    status: order.status,
    note: `Refund of ${formatRupees(amountInPaise)} initiated via Cashfree (refund id ${refundId}), pending confirmation.`,
  })

  return NextResponse.json({ id: order.id, refundId, amount: amountInPaise, status: order.status })
}
