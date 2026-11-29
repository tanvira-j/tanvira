"use client"

import { Minus, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { useCart } from "@/lib/cart/cart-context"

export function PdpAddToCart({
  productId,
  name,
  price,
  image,
  imageBlurDataURL,
  slug,
  stock,
}: {
  productId: string
  name: string
  price: number
  image?: string
  imageBlurDataURL?: string | null
  slug: string
  stock: number
}) {
  const { items, addItem, updateQty } = useCart()
  const quantity = items.find((item) => item.productId === productId)?.qty ?? 0
  const outOfStock = stock <= 0

  function handleAdd() {
    addItem({ productId, name, price, image, imageBlurDataURL, slug })
    toast.success(`${name} added to cart`)
  }

  if (quantity > 0) {
    return (
      <div
        role="group"
        aria-label={`Quantity controls for ${name}`}
        className="flex h-12 w-full items-center justify-between rounded-md border border-border bg-background sm:w-fit"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          onClick={() => updateQty(productId, quantity - 1)}
          aria-label={quantity === 1 ? `Remove ${name} from cart` : `Decrease ${name} quantity`}
          className="h-full w-12 rounded-r-none"
        >
          {quantity === 1 ? <Trash2 aria-hidden="true" /> : <Minus aria-hidden="true" />}
        </Button>
        <span
          aria-live="polite"
          aria-atomic="true"
          className="min-w-10 px-2 text-center text-sm font-medium tabular-nums"
        >
          <span className="sr-only">Quantity in cart: </span>
          {quantity}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          onClick={() => updateQty(productId, quantity + 1)}
          aria-label={`Increase ${name} quantity`}
          disabled={quantity >= stock}
          className="h-full w-12 rounded-l-none"
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
    )
  }

  return (
    <Button
      type="button"
      size="lg"
      onClick={handleAdd}
      disabled={outOfStock}
      className="w-full transition-transform duration-150 active:scale-[0.98] sm:w-auto"
    >
      {outOfStock ? "Out of stock" : "Add to Cart"}
    </Button>
  )
}
