import type { addresses, orders } from "@/db/schema"

export type Order = typeof orders.$inferSelect
export type Address = typeof addresses.$inferSelect

/**
 * Decouples route handlers/admin UI from Delhivery's concrete API shape,
 * which is unconfirmed until real account credentials/docs are available
 * (see lib/delivery/delhivery.ts). Swapping providers later only means a
 * new implementation of this interface.
 */
export interface DeliveryProvider {
  createShipment(
    order: Order,
    address: Address,
  ): Promise<{ waybillNumber: string; trackingUrl: string }>

  schedulePickup(input: {
    waybillNumber: string
    pickupDate: string
    packageCount: number
  }): Promise<{ confirmed: boolean }>

  scheduleReturnPickup(
    order: Order,
    address: Address,
    pickupDate: string,
  ): Promise<{ returnWaybillNumber: string }>

  cancelShipment(waybillNumber: string): Promise<{ cancelled: boolean }>
}
