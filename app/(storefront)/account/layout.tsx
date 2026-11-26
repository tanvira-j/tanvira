import { AccountNav } from "@/components/storefront/account-nav"
import { Suspense } from "react"

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-6 sm:px-6 sm:pt-8">
      <AccountNav />

      <Suspense
        fallback={
          <div className="mt-6 text-center text-sm text-muted-foreground">
            Loading...
          </div>
        }
      >
        {children}
      </Suspense>
    </div>
  )
}
