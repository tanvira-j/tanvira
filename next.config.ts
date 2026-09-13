import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Standalone output for a minimal, self-contained Docker runtime image
  // (see infra/Dockerfile) — irrelevant to the default Vercel deployment,
  // which ignores this setting.
  output: "standalone",
  // Enables next/navigation's forbidden()/unauthorized() — used to gate the
  // order-detail pages to their owner or an admin (see lib/orders/access.ts).
  experimental: {
    authInterrupts: true,
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "cdn.sanity.io" }],
  },
  async headers() {
    return [
      {
        // Matches all API routes under /api/
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Credentials", value: "true" },
          { key: "Access-Control-Allow-Origin", value: "*" }, // Change * to specific domain for security
          { key: "Access-Control-Allow-Methods", value: "GET,OPTIONS,PATCH,DELETE,POST,PUT" },
          { key: "Access-Control-Allow-Headers", value: "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization" },
        ]
      }
    ]
  }
}

export default nextConfig
