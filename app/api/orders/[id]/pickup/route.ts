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
  // Delhivery pickups don't run Sundays — roll a Sunday default to Monday.
  if (date.getDay() === 0) date.setDate(date.getDate() + 1)
  return date.toISOString().slice(0, 10)
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(request))) {
    return apiError(
      401,
      "unauthorized",
      "Missing or invalid admin credentials."
    )
  }

  const parsed = schedulePickupSchema.safeParse(await request.json())
  if (!parsed.success) {
    return apiError(
      400,
      "validation_error",
      parsed.error.issues[0]?.message ?? "Invalid input."
    )
  }
  const pickupDate = parsed.data.pickupDate ?? nextBusinessDay()

  const { id } = await params
  const [order] = await db.select().from(orders).where(eq(orders.id, id))
  if (!order) {
    return apiError(404, "not_found", "No order found with that ID.")
  }

  // Guarded (unlike the free-form /status route) — scheduling a pickup only
  // makes sense on a confirmed, not-yet-shipped order.
  if (order.status !== "confirmed") {
    return apiError(
      409,
      "invalid_status_transition",
      `Order must be "confirmed" to schedule a pickup — it is currently "${order.status}".`
    )
  }

  const [address] = await db
    .select()
    .from(addresses)
    .where(eq(addresses.id, order.addressId))
  if (!address) {
    return apiError(
      404,
      "not_found",
      "Order's delivery address could not be found."
    )
  }

  let waybillNumber = order.waybillNumber
  let trackingUrl = order.trackingUrl

  try {
    if (!waybillNumber) {
      const shipment = await deliveryProvider.createShipment(order, address)
      waybillNumber = shipment.waybillNumber
      trackingUrl = shipment.trackingUrl

      console.log(
        `Created Delhivery shipment for order ${order.id} — AWB ${waybillNumber}`
      )
    }

    await deliveryProvider.schedulePickup({
      waybillNumber,
      pickupDate,
      packageCount: 1,
    })

    console.log(
      `Scheduled Delhivery pickup for order ${order.id} — AWB ${waybillNumber} on ${pickupDate}`
    )
  } catch (err) {
    // Don't touch the order on failure — admin can retry, or fall back to
    // the manual /ship route.

    console.log(
      `Delhivery pickup scheduling failed for order ${order.id} — AWB ${waybillNumber} on ${pickupDate}:`,
      err
    )

    return apiError(
      502,
      "delivery_provider_error",
      err instanceof Error ? err.message : "Delhivery pickup scheduling failed."
    )
  }

  // Per the confirmed decision: a successful pickup auto-advances to "shipped".
  await db
    .update(orders)
    .set({
      status: "shipped",
      courierPartner: "delhivery",
      waybillNumber,
      trackingUrl,
      pickupScheduledDate: pickupDate,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, order.id))

  await db.insert(orderStatusHistory).values({
    orderId: order.id,
    status: "shipped",
    note: `Delhivery pickup scheduled for ${formatDate(pickupDate)} — AWB ${waybillNumber}`,
  })

  return NextResponse.json({
    id: order.id,
    status: "shipped",
    waybillNumber,
    trackingUrl,
    pickupScheduledDate: pickupDate,
  })
}
