import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"

import { db } from "@/db"
import { orderStatusHistory, orders } from "@/db/schema"
import { apiError } from "@/lib/api-response"
import { deliveryProvider } from "@/lib/delivery"
import { isAdminRequest } from "@/lib/orders/admin-auth"
import { updateOrderStatusSchema } from "@/lib/validations/order"

// Free-form admin override — any current status to any target status is
// accepted (no transition guard), for cases like "payment was done but an
// issue happened" that don't fit the happy-path shipping flow. See PLAN.md § 4.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest(request))) {
    return apiError(401, "unauthorized", "Missing or invalid admin credentials.")
  }

  const parsed = updateOrderStatusSchema.safeParse(await request.json())
  if (!parsed.success) {
    return apiError(400, "validation_error", parsed.error.issues[0]?.message ?? "Invalid input.")
  }
  const { status, note } = parsed.data

  const { id } = await params
  const [order] = await db.select().from(orders).where(eq(orders.id, id))
  if (!order) {
    return apiError(404, "not_found", "No order found with that ID.")
  }

  let cancelNote: string | null = null
  // If a Delhivery shipment/pickup was already scheduled but the order never
  // actually shipped, best-effort cancel it with Delhivery before cancelling
  // the order — a courier-side failure doesn't block the admin action, it's
  // just a manual follow-up. See PLAN.md § 4 step 3, § 7a.
  if (status === "cancelled" && order.waybillNumber && order.status !== "shipped") {
    try {
      await deliveryProvider.cancelShipment(order.waybillNumber)
      cancelNote = `Delhivery shipment ${order.waybillNumber} cancelled.`
    } catch (err) {
      cancelNote = `Delhivery shipment ${order.waybillNumber} cancel failed (${
        err instanceof Error ? err.message : "unknown error"
      }) — cancel with the courier manually.`
    }
  }

  await db
    .update(orders)
    .set({ status, updatedAt: new Date() })
    .where(eq(orders.id, order.id))

  const combinedNote = [note, cancelNote].filter(Boolean).join(" ") || null
  await db.insert(orderStatusHistory).values({
    orderId: order.id,
    status,
    note: combinedNote,
  })

  return NextResponse.json({ id: order.id, status })
}
