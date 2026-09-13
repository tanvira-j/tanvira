import { auth } from "@/lib/auth"

/**
 * Shared by every admin-only order-status-changing route: an authenticated
 * Better Auth admin session, or the legacy shared secret used by the Sanity
 * Studio "Ship Order" tool (which has no session) — see
 * app/api/orders/[id]/ship/route.ts, the original source of this pattern.
 */
export async function isAdminRequest(request: Request): Promise<boolean> {
  const session = await auth.api.getSession({ headers: request.headers })
  if (session?.user.role === "admin") return true

  const secret = request.headers.get("x-admin-secret")
  return !!secret && secret === process.env.ADMIN_API_SECRET
}
