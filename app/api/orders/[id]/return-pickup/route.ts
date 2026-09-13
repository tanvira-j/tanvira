import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"

import { db } from "@/db"
import { addresses, orderStatusHistory, orders } from "@/db/schema"
import { apiError } from "@/lib/api-response"
import { deliveryProvider } from "@/lib/delivery"
import { formatDate } from "@/lib/format"
import { isAdminRequest } from "@/lib/orders/admin-auth"
import { schedulePickupSchema } from "@/lib/validations/order"

function nextBusinessDay(): string {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  if (date.getDay() === 0) date.setDate(date.getDate() + 1)
  return date.toISOString().slice(0, 10)
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest(request))) {
    return apiError(401, "unauthorized", "Missing or invalid admin credentials.")
  }

  const parsed = schedulePickupSchema.safeParse(await request.json())
  if (!parsed.success) {
    return apiError(400, "validation_error", parsed.error.issues[0]?.message ?? "Invalid input.")
  }
  const pickupDate = parsed.data.pickupDate ?? nextBusinessDay()

  const { id } = await params
  const [order] = await db.select().from(orders).where(eq(orders.id, id))
  if (!order) {
    return apiError(404, "not_found", "No order found with that ID.")
  }

  if (order.status !== "return_requested") {
    return apiError(
      409,
      "invalid_status_transition",
      `Order must be "return_requested" to schedule a return pickup — it is currently "${order.status}".`,
    )
  }

  const [address] = await db.select().from(addresses).where(eq(addresses.id, order.addressId))
  if (!address) {
    return apiError(404, "not_found", "Order's delivery address could not be found.")
  }

  let returnWaybillNumber: string
  try {
    ;({ returnWaybillNumber } = await deliveryProvider.scheduleReturnPickup(
      order,
      address,
      pickupDate,
    ))
  } catch (err) {
    return apiError(
      502,
      "delivery_provider_error",
      err instanceof Error ? err.message : "Delhivery return pickup scheduling failed.",
    )
  }

  await db
    .update(orders)
    .set({
      status: "return_picked_up",
      returnWaybillNumber,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, order.id))

  await db.insert(orderStatusHistory).values({
    orderId: order.id,
    status: "return_picked_up",
    note: `Delhivery return pickup scheduled for ${formatDate(pickupDate)} — return AWB ${returnWaybillNumber}`,
  })

  return NextResponse.json({
    id: order.id,
    status: "return_picked_up",
    returnWaybillNumber,
  })
}
