ALTER TYPE "public"."order_status" ADD VALUE 'payment_failed';--> statement-breakpoint
ALTER TYPE "public"."order_status" ADD VALUE 'on_hold';--> statement-breakpoint
ALTER TYPE "public"."order_status" ADD VALUE 'return_requested';--> statement-breakpoint
ALTER TYPE "public"."order_status" ADD VALUE 'return_picked_up';--> statement-breakpoint
ALTER TYPE "public"."order_status" ADD VALUE 'returned';--> statement-breakpoint
DROP INDEX "order_status_history_order_id_status_uidx";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "courier_partner" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "waybill_number" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "return_waybill_number" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pickup_scheduled_date" text;--> statement-breakpoint
CREATE INDEX "order_status_history_order_id_idx" ON "order_status_history" USING btree ("order_id");