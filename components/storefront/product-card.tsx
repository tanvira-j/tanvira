"use client"

import Image from "next/image"
import Link from "next/link"
import { Minus, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { useCart } from "@/lib/cart/cart-context"
import { formatRupees } from "@/lib/format"
import { getBlurPlaceholderProps } from "@/sanity/lib/image"

export interface ProductCardData {
  id: string
  name: string
  slug: string
  price: number // paise
  compareAtPrice?: number | null // paise
  images: { url: string; alt?: string; lqip?: string | null }[]
  isBundle?: boolean
  stock: number
}

export function ProductCard({ product }: { product: ProductCardData }) {
  const { items, addItem, updateQty } = useCart()
  const image = product.images?.[0]
  const quantity = items.find((item) => item.productId === product.id)?.qty ?? 0
  const outOfStock = product.stock <= 0
  const hasDiscount = !!product.compareAtPrice && product.compareAtPrice > product.price
  const discountPercent = hasDiscount
    ? Math.round((1 - product.price / product.compareAtPrice!) * 100)
    : 0

  function handleQuickAdd() {
    if (outOfStock) return

    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      image: image?.url,
      imageBlurDataURL: image?.lqip,
      slug: product.slug,
    })
    toast.success(`${product.name} added to cart`)
  }

  return (
    <article className="group overflow-hidden rounded-xl bg-card shadow-sm transition-shadow duration-200 hover:shadow-md">
      <div className="relative aspect-square overflow-hidden bg-muted">
        <Link
          href={`/products/${product.slug}`}
          aria-label={`View ${product.name}`}
          className="absolute inset-0 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {image ? (
            <Image
              src={image.url}
              alt={image.alt ?? product.name}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              {...getBlurPlaceholderProps(image.lqip)}
            />
          ) : null}

          <div className="absolute top-2 left-2 flex flex-col gap-1">
            {hasDiscount ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                {discountPercent}% OFF
              </span>
            ) : null}
            {product.isBundle ? (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                BUNDLE
              </span>
            ) : null}
          </div>
        </Link>

        {quantity > 0 ? (
          <div
            role="group"
            aria-label={`Quantity controls for ${product.name}`}
            className="absolute right-2 bottom-2 z-10 flex h-11 items-center gap-0.5 rounded-full border border-border bg-background p-0.5 shadow-sm"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              onClick={() => updateQty(product.id, quantity - 1)}
              aria-label={
                quantity === 1
                  ? `Remove ${product.name} from cart`
                  : `Decrease ${product.name} quantity`
              }
              className="h-full w-10 rounded-full"
            >
              {quantity === 1 ? <Trash2 aria-hidden="true" /> : <Minus aria-hidden="true" />}
            </Button>
            <span
              aria-live="polite"
              aria-atomic="true"
              className="min-w-6 text-center text-sm font-medium tabular-nums"
            >
              <span className="sr-only">Quantity in cart: </span>
              {quantity}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              onClick={() => updateQty(product.id, quantity + 1)}
              aria-label={`Increase ${product.name} quantity`}
              disabled={quantity >= product.stock}
              className="h-full w-10 rounded-full"
            >
              <Plus aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={handleQuickAdd}
            disabled={outOfStock}
            aria-label={
              outOfStock ? `${product.name} is sold out` : `Add ${product.name} to cart`
            }
            className="absolute right-2 bottom-2 z-10 h-11 rounded-full px-3 text-xs shadow-sm"
          >
            <Plus aria-hidden="true" />
            {outOfStock ? "Sold out" : "Add to cart"}
          </Button>
        )}
      </div>

      <div className="p-2.5 sm:p-3">
        <Link
          href={`/products/${product.slug}`}
          className="block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <p className="truncate text-xs text-foreground sm:text-sm">{product.name}</p>
          <div className="mt-1 flex items-baseline gap-1.5">
            <p className="text-sm font-medium text-primary">{formatRupees(product.price)}</p>
            {hasDiscount ? (
              <p className="text-xs text-muted-foreground line-through">
                {formatRupees(product.compareAtPrice!)}
              </p>
            ) : null}
          </div>
        </Link>
      </div>
    </article>
  )
}
