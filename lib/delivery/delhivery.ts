import type { Address, DeliveryProvider, Order } from "./types"

/**
 * Delhivery B2C Client API — endpoint paths/payload shapes below match the
 * publicly documented "Client Integration" API as of writing, but should be
 * verified against the account's actual API version/docs once credentials
 * are available (see PLAN.md § 9). No webhook/signature verification here
 * per the "B2C, I'll test manually" note — this only makes outbound calls.
 */

function baseUrl() {
  return (
    process.env.DELHIVERY_BASE_URL ?? "https://staging-express.delhivery.com"
  )
}

function authHeaders() {
  return {
    "content-type": "application/json",
    accept: "application/json",
    authorization: `Token ${process.env.DELHIVERY_API_TOKEN}`,
  }
}

function pickupLocation() {
  return process.env.DELHIVERY_PICKUP_LOCATION!
}

async function parseJsonResponse(res: Response) {
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export class DelhiveryProvider implements DeliveryProvider {
  // POST /api/cmu/create.json — creates a forward shipment/waybill for the
  // order, picked up from our registered warehouse (pickupLocation), not the
  // customer's address.
  async createShipment(
    order: Order,
    address: Address
  ): Promise<{ waybillNumber: string; trackingUrl: string }> {
    const shipment = {
      order: order.id,
      order_date: order.createdAt.toISOString(),
      total_amount: order.total / 100,
      name: address.line1,
      add: [address.line1, address.line2].filter(Boolean).join(", "),
      city: address.city,
      state: address.state,
      country: "India",
      pin: address.pincode,
      phone: address.phone,
      products_desc: order.items.map((i) => i.name).join(", "),
      cod_amount: 0, // Cashfree-prepaid orders only — see PLAN.md scope
      payment_mode: "Prepaid",
      return_pin: "",
      return_city: "",
      return_phone: "",
      return_add: "",
      return_state: "",
      return_country: "",
      hsn_code: "",
      seller_add: "",
      seller_name: "",
      seller_inv: "",
      quantity: "",
      waybill: "86331710000011",
      shipment_width: "",
      shipment_height: "",
      weight: "",
      seller_gst_tin: "",
      shipping_mode: "Surface",
      address_type: "",
    }

    const url = `${baseUrl()}/api/cmu/create.json`

    const payload = {
      shipments: [shipment],
      pickup_location: {
        name: "C/113",
        add: "B/108, Om shiv chaya, Bhayander",
        city: "Mumbai",
        pin_code: 401105,
        country: "India",
        phone: "9987057317",
      },
    }

    console.log(payload)

    const res = await fetch(url, {
      method: "POST",
      headers: authHeaders(),
      body: `format=json&data=${encodeURIComponent(JSON.stringify(payload))}`,
    })

    const data = await parseJsonResponse(res)
    const packageResult = data?.packages?.[0]
    if (!res.ok || !packageResult?.waybill) {
      throw new Error(
        `Delhivery create shipment failed: ${res.status} ${JSON.stringify(data)}`
      )
    }

    return {
      waybillNumber: packageResult.waybill,
      trackingUrl: `${baseUrl()}/track/package/${packageResult.waybill}`,
    }
  }

  // POST /fm/request/new/ — "Generate Pickup Request" for our warehouse on a
  // given date. Delhivery schedules pickups per warehouse-per-day rather
  // than strictly per shipment, so calling this once per "Schedule pickup"
  // click for the same location/date is expected to be a no-op on retry —
  // worth confirming against the live account (see PLAN.md § 9).
  async schedulePickup(input: {
    waybillNumber: string
    pickupDate: string
    packageCount: number
  }): Promise<{ confirmed: boolean }> {
    const res = await fetch(`${baseUrl()}/fm/request/new/`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        pickup_location: pickupLocation(),
        pickup_date: input.pickupDate,
        pickup_time: "14:00:00",
        expected_package_count: input.packageCount,
      }),
    })

    const data = await parseJsonResponse(res)
    if (!res.ok) {
      throw new Error(
        `Delhivery schedule pickup failed: ${res.status} ${JSON.stringify(data)}`
      )
    }

    return { confirmed: true }
  }

  // Reverse pickup: same create-shipment endpoint with a return flag and the
  // customer's address as the pickup point instead of the warehouse.
  async scheduleReturnPickup(
    order: Order,
    address: Address,
    pickupDate: string
  ): Promise<{ returnWaybillNumber: string }> {
    const shipment = {
      order: `${order.id}-return`,
      order_date: pickupDate,
      total_amount: order.total / 100,
      name: address.line1,
      add: [address.line1, address.line2].filter(Boolean).join(", "),
      city: address.city,
      state: address.state,
      pin: address.pincode,
      phone: address.phone,
      products_desc: order.items.map((i) => i.name).join(", "),
      return_pickup_date: pickupDate,
      payment_mode: "Pickup",
    }

    const res = await fetch(`${baseUrl()}/api/cmu/create.json`, {
      method: "POST",
      headers: authHeaders(),
      body: `format=json&data=${encodeURIComponent(
        JSON.stringify({
          shipments: [shipment],
          pickup_location: { name: pickupLocation() },
        })
      )}`,
    })

    const data = await parseJsonResponse(res)
    const packageResult = data?.packages?.[0]
    if (!res.ok || !packageResult?.waybill) {
      throw new Error(
        `Delhivery schedule return pickup failed: ${res.status} ${JSON.stringify(data)}`
      )
    }

    return { returnWaybillNumber: packageResult.waybill }
  }

  // Cancels a waybill that hasn't been picked up yet — used when an admin
  // cancels an order after a shipment/pickup was already scheduled with
  // Delhivery (see app/api/orders/[id]/status/route.ts). Best-effort: a
  // failure here does not block the order cancellation.
  async cancelShipment(waybillNumber: string): Promise<{ cancelled: boolean }> {
    const res = await fetch(`${baseUrl()}/api/p/edit`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ waybill: waybillNumber, cancellation: true }),
    })

    if (!res.ok) {
      const data = await parseJsonResponse(res)
      throw new Error(
        `Delhivery cancel shipment failed: ${res.status} ${JSON.stringify(data)}`
      )
    }

    return { cancelled: true }
  }
}
