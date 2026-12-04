ALTER TABLE "event_payments" ADD COLUMN "payment_method_id" uuid;--> statement-breakpoint
ALTER TABLE "event_payments" ADD COLUMN "method_name" text;--> statement-breakpoint
ALTER TABLE "event_payments" ADD COLUMN "method_type" "payment_method_type";--> statement-breakpoint
UPDATE "event_payments" SET
  "method_name" = CASE "method"
    WHEN 'zelle' THEN 'Zelle'
    WHEN 'cash' THEN 'Efectivo'
    WHEN 'card' THEN 'Tarjeta'
    WHEN 'check' THEN 'Cheque'
    WHEN 'transfer' THEN 'Transferencia'
  END,
  "method_type" = (CASE "method"
    WHEN 'zelle' THEN 'wallet'
    WHEN 'cash' THEN 'cash'
    WHEN 'card' THEN 'card'
    WHEN 'check' THEN 'check'
    WHEN 'transfer' THEN 'bank'
  END)::"payment_method_type";--> statement-breakpoint
ALTER TABLE "event_payments" ALTER COLUMN "method_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "event_payments" ALTER COLUMN "method_type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "event_payments" ADD CONSTRAINT "event_payments_payment_method_id_payment_methods_id_fk" FOREIGN KEY ("payment_method_id") REFERENCES "public"."payment_methods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_payments" DROP COLUMN "method";--> statement-breakpoint
ALTER TABLE "events" DROP COLUMN "payment_method";--> statement-breakpoint
DROP TYPE "public"."payment_method";
