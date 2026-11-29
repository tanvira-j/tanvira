"use client"

import { useEffect, useMemo } from "react"
import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

export interface CartItem {
  productId: string
  name: string
  price: number // paise
  qty: number
  image?: string
  imageBlurDataURL?: string | null
  slug: string
}

const STORAGE_KEY = "tanvira-cart"
interface CartState {
  items: CartItem[]
  addItem: (item: Omit<CartItem, "qty">, qty?: number) => void
  updateQty: (productId: string, qty: number) => void
  removeItem: (productId: string) => void
  clear: () => void
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item, qty = 1) =>
        set((state) => {
          const existing = state.items.find((current) => current.productId === item.productId)
          return {
            items: existing
              ? state.items.map((current) =>
                  current.productId === item.productId
                    ? { ...current, qty: current.qty + qty }
                    : current,
                )
              : [...state.items, { ...item, qty }],
          }
        }),
      updateQty: (productId, qty) =>
        set((state) => ({
          items:
            qty <= 0
              ? state.items.filter((item) => item.productId !== productId)
              : state.items.map((item) => (item.productId === productId ? { ...item, qty } : item)),
        })),
      removeItem: (productId) =>
        set((state) => ({
          items: state.items.filter((item) => item.productId !== productId),
        })),
      clear: () => set({ items: [] }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
      skipHydration: true,
    },
  ),
)

export function CartProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void useCartStore.persist.rehydrate()
  }, [])

  return children
}

export function useCart() {
  const items = useCartStore((state) => state.items)
  const addItem = useCartStore((state) => state.addItem)
  const updateQty = useCartStore((state) => state.updateQty)
  const removeItem = useCartStore((state) => state.removeItem)
  const clear = useCartStore((state) => state.clear)
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.price * item.qty, 0), [items])
  const count = useMemo(() => items.reduce((sum, item) => sum + item.qty, 0), [items])

  return { items, addItem, updateQty, removeItem, clear, subtotal, count }
}
