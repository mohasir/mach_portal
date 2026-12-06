ALTER TABLE "event_payments" RENAME TO "quote_payments";--> statement-breakpoint
ALTER TABLE "event_payment_attachments" RENAME TO "quote_payment_attachments";--> statement-breakpoint
ALTER TABLE "quote_payments" ADD COLUMN "quote_id" uuid;--> statement-breakpoint
UPDATE "quote_payments" p SET "quote_id" = e."quote_id" FROM "events" e WHERE e."id" = p."event_id";--> statement-breakpoint
ALTER TABLE "quote_payments" ALTER COLUMN "quote_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "deposit_paid" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "balance_paid" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "quotes" q SET "deposit_paid" = e."deposit_paid", "balance_paid" = e."balance_paid" FROM "events" e WHERE e."quote_id" = q."id";--> statement-breakpoint
ALTER TABLE "quote_payments" DROP CONSTRAINT "event_payments_event_id_events_id_fk";--> statement-breakpoint
ALTER TABLE "quote_payments" DROP COLUMN "event_id";--> statement-breakpoint
ALTER TABLE "quote_payments" ADD CONSTRAINT "quote_payments_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_payments" RENAME CONSTRAINT "event_payments_pkey" TO "quote_payments_pkey";--> statement-breakpoint
ALTER TABLE "quote_payment_attachments" RENAME CONSTRAINT "event_payment_attachments_pkey" TO "quote_payment_attachments_pkey";--> statement-breakpoint
ALTER TABLE "quote_payments" RENAME CONSTRAINT "event_payments_tenant_id_organization_id_fk" TO "quote_payments_tenant_id_organization_id_fk";--> statement-breakpoint
ALTER TABLE "quote_payments" RENAME CONSTRAINT "event_payments_payment_method_id_payment_methods_id_fk" TO "quote_payments_payment_method_id_payment_methods_id_fk";--> statement-breakpoint
ALTER TABLE "quote_payments" RENAME CONSTRAINT "event_payments_created_by_id_user_id_fk" TO "quote_payments_created_by_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "quote_payment_attachments" RENAME CONSTRAINT "event_payment_attachments_tenant_id_organization_id_fk" TO "quote_payment_attachments_tenant_id_organization_id_fk";--> statement-breakpoint
ALTER TABLE "quote_payment_attachments" RENAME CONSTRAINT "event_payment_attachments_payment_id_event_payments_id_fk" TO "quote_payment_attachments_payment_id_quote_payments_id_fk";--> statement-breakpoint
ALTER TABLE "quote_payment_attachments" RENAME CONSTRAINT "event_payment_attachments_created_by_id_user_id_fk" TO "quote_payment_attachments_created_by_id_user_id_fk";--> statement-breakpoint
ALTER INDEX "event_payments_tenant_idx" RENAME TO "quote_payments_tenant_idx";--> statement-breakpoint
ALTER INDEX "event_payment_attachments_tenant_idx" RENAME TO "quote_payment_attachments_tenant_idx";--> statement-breakpoint
CREATE INDEX "quote_payments_quote_idx" ON "quote_payments" USING btree ("quote_id");--> statement-breakpoint
ALTER POLICY "event_payments_tenant_isolation" ON "quote_payments" RENAME TO "quote_payments_tenant_isolation";--> statement-breakpoint
ALTER POLICY "event_payment_attachments_tenant_isolation" ON "quote_payment_attachments" RENAME TO "quote_payment_attachments_tenant_isolation";--> statement-breakpoint
ALTER TABLE "events" DROP COLUMN "deposit_paid";--> statement-breakpoint
ALTER TABLE "events" DROP COLUMN "balance_paid";--> statement-breakpoint
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conrelid::regclass AS tbl, conname::text AS name FROM pg_constraint
    WHERE conrelid IN ('quote_payments'::regclass, 'quote_payment_attachments'::regclass)
      AND contype = 'n' AND conname LIKE 'event\_%'
  LOOP
    EXECUTE format('ALTER TABLE %s RENAME CONSTRAINT %I TO %I', c.tbl, c.name,
      regexp_replace(c.name, '^event_', 'quote_'));
  END LOOP;
END $$;
