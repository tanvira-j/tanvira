import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { auth } from "@/lib/auth"

/**
 * Role guard for admin-only pages (app/admin/**). Redirects to /login if
 * signed out, to / if signed in but not an admin. Used by the admin layout
 * and, redundantly (defense-in-depth, matching the per-page checks in
 * app/(storefront)/account/**), by each admin page directly.
 */
export async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/login")
  if (session.user.role !== "admin") redirect("/")
  return session
}
