ALTER TABLE "app_settings" ADD COLUMN "invoice_notes" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "pdf_url" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "pdf_key" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "pdf_generated_at" timestamp;--> statement-breakpoint
-- Roles that void invoices also regenerate their PDF. Only roles that gained the permission get
-- the version bump.
WITH "granted" AS (
  INSERT INTO "role_permission" ("role_id", "tenant_id", "resource", "action", "scope")
  SELECT p."role_id", p."tenant_id", 'invoice', 'regenerate_pdf', p."scope"
  FROM "role_permission" p
  WHERE p."resource" = 'invoice' AND p."action" = 'void'
  ON CONFLICT DO NOTHING
  RETURNING "role_id"
)
UPDATE "role" r SET "version" = r."version" + 1, "updated_at" = now()
WHERE r."id" IN (SELECT "role_id" FROM "granted");
