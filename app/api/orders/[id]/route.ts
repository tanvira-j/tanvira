import { NextResponse } from "next/server"

import { auth } from "@/lib/auth"
import { apiError } from "@/lib/api-response"
import { getOrderWithTimeline } from "@/lib/orders/db"

// Session-gated — an admin can look up any order; a signed-in customer only
// their own. (Previously a no-session "shareable link", which let anyone
// who had/guessed an order id view another customer's order.)
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) {
    return apiError(401, "unauthorized", "You must be signed in to view this order.")
  }

  const { id } = await params

  const order = await getOrderWithTimeline(id)
  if (!order) {
    return apiError(404, "not_found", "No order found with that ID.")
  }

  if (session.user.role !== "admin" && session.user.id !== order.userId) {
    return apiError(403, "forbidden", "You don't have access to this order.")
  }

  return NextResponse.json(order)
}
