import type { PortableTextBlock } from "@portabletext/react"

import type { ProductCardData } from "@/components/storefront/product-card"
import type { ACTIVE_BANNERS_QUERY_RESULT } from "@/sanity.types"

export interface SanityImage {
  url: string
  alt?: string
}

export interface Category {
  id: string
  name: string
  slug: string
}

export type Banner = ACTIVE_BANNERS_QUERY_RESULT[number]

export interface ProductDetail extends ProductCardData {
  description: PortableTextBlock[]
  category: { name: string; slug: string } | null
  bundleItems: ProductCardData[]
}

export interface PaginatedProducts {
  items: ProductCardData[]
  total: number
}
