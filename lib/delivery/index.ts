import { DelhiveryProvider } from "./delhivery"
import type { DeliveryProvider } from "./types"

// Single entry point for route handlers — `import { deliveryProvider } from
// "@/lib/delivery"` — so swapping couriers later never touches call sites.
export const deliveryProvider: DeliveryProvider = new DelhiveryProvider()

export type { DeliveryProvider, Order, Address } from "./types"
