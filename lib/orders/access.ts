import { headers } from "next/headers"
import { forbidden, redirect } from "next/navigation"

import { auth } from "@/lib/auth"

/**
 * The order-detail pages used to be reachable via a no-session "shareable
 * link" — that let anyone who guessed/received an order id view any
 * customer's order (name, address, items). Now: an admin can view any
 * order; a signed-in customer can only view their own; anyone else is
 * redirected to log in (or 403'd if logged in as someone else).
 */
export async function requireOrderAccess(order: { userId: string }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/login")
  if (session.user.role !== "admin" && session.user.id !== order.userId) forbidden()
}
