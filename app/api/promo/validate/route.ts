import { NextResponse } from "next/server"

import { apiError } from "@/lib/api-response"
import { validatePromoCode } from "@/lib/promo/db"
import { validatePromoSchema } from "@/lib/validations/promo"
import { auth } from "@/lib/auth"
import { headers } from "next/headers"

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) {
    return apiError(
      401,
      "unauthorized",
      "You must be signed in to place an order."
    )
  }

  const parsed = validatePromoSchema.safeParse(await request.json())
  if (!parsed.success) {
    return apiError(
      400,
      "validation_error",
      parsed.error.issues[0]?.message ?? "Invalid request body."
    )
  }

  const result = await validatePromoCode(
    parsed.data.code,
    parsed.data.cartTotal,
    session.user.id
  )
  return NextResponse.json(result)
}
