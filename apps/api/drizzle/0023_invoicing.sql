CREATE TABLE "document_sequences" (
	"tenant_id" text NOT NULL,
	"document_type" text NOT NULL,
	"prefix" text NOT NULL,
	"next_value" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "document_sequences_tenant_id_document_type_pk" PRIMARY KEY("tenant_id","document_type")
);
--> statement-breakpoint
ALTER TABLE "document_sequences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" text NOT NULL,
	"invoice_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"unit_name" text,
	"quantity" integer,
	"amount" integer NOT NULL,
	"tax_rate" numeric(6, 5),
	"tax_amount" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "invoice_lines_kind_check" CHECK ("invoice_lines"."kind" in ('line', 'charge'))
);
--> statement-breakpoint
ALTER TABLE "invoice_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" text NOT NULL,
	"quote_id" uuid NOT NULL,
	"type" text DEFAULT 'invoice' NOT NULL,
	"seq" integer NOT NULL,
	"number" text NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"issued_at" timestamp DEFAULT now() NOT NULL,
	"subtotal" integer DEFAULT 0 NOT NULL,
	"discount_amount" integer DEFAULT 0 NOT NULL,
	"tax_amount" integer DEFAULT 0 NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"client_name" text NOT NULL,
	"client_type" text,
	"document_type" text,
	"document_number" text,
	"client_email" text,
	"client_phone" text,
	"client_address" text,
	"payment_method_name" text,
	"payment_method_type" text,
	"payment_method_details" jsonb,
	"voided_at" timestamp,
	"voided_by_id" text,
	"void_reason" text,
	"created_by_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_tenant_number_unique" UNIQUE("tenant_id","number"),
	CONSTRAINT "invoices_tenant_type_seq_unique" UNIQUE("tenant_id","type","seq"),
	CONSTRAINT "invoices_type_check" CHECK ("invoices"."type" = 'invoice'),
	CONSTRAINT "invoices_status_check" CHECK ("invoices"."status" in ('issued', 'voided'))
);
--> statement-breakpoint
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "invoice_settlement" text DEFAULT 'ask' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_tenant_id_organization_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_tenant_id_organization_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tenant_id_organization_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_voided_by_id_user_id_fk" FOREIGN KEY ("voided_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invoice_lines_tenant_invoice_idx" ON "invoice_lines" USING btree ("tenant_id","invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_active_quote_uidx" ON "invoices" USING btree ("quote_id") WHERE "invoices"."status" <> 'voided';--> statement-breakpoint
CREATE INDEX "invoices_tenant_issued_idx" ON "invoices" USING btree ("tenant_id","issued_at");--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_invoice_settlement_check" CHECK ("app_settings"."invoice_settlement" in ('never', 'ask', 'always'));--> statement-breakpoint
CREATE POLICY "document_sequences_tenant_isolation" ON "document_sequences" AS PERMISSIVE FOR ALL TO public USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));--> statement-breakpoint
CREATE POLICY "invoice_lines_tenant_isolation" ON "invoice_lines" AS PERMISSIVE FOR ALL TO public USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));--> statement-breakpoint
CREATE POLICY "invoices_tenant_isolation" ON "invoices" AS PERMISSIVE FOR ALL TO public USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));--> statement-breakpoint
-- Existing roles receive invoice permissions as the base role templates give them to new
-- organizations: roles that create quotes create and read invoices with the scope they read
-- quotes with, and roles that edit tax rates also void them and manage the invoicing settings.
-- Only roles that gained a permission get the version bump.
WITH "granted" AS (
  INSERT INTO "role_permission" ("role_id", "tenant_id", "resource", "action", "scope")
  SELECT p."role_id", p."tenant_id", 'invoice', c."action", coalesce(q."scope", 'all'::"permission_scope")
  FROM "role_permission" p
  CROSS JOIN (VALUES ('create'), ('read')) AS c("action")
  LEFT JOIN "role_permission" q
    ON q."role_id" = p."role_id" AND q."resource" = 'quote' AND q."action" = 'read'
  WHERE p."resource" = 'quote' AND p."action" = 'create'
  UNION
  SELECT p."role_id", p."tenant_id", 'invoice', 'void', 'all'::"permission_scope"
  FROM "role_permission" p
  WHERE p."resource" = 'tax_rates' AND p."action" = 'update'
  UNION
  SELECT p."role_id", p."tenant_id", 'invoice_settings', c."action", 'all'::"permission_scope"
  FROM "role_permission" p
  CROSS JOIN (VALUES ('view'), ('update')) AS c("action")
  WHERE p."resource" = 'tax_rates' AND p."action" = 'update'
  ON CONFLICT DO NOTHING
  RETURNING "role_id"
)
UPDATE "role" r SET "version" = r."version" + 1, "updated_at" = now()
WHERE r."id" IN (SELECT "role_id" FROM "granted");--> statement-breakpoint
-- drizzle-kit does not emit FORCE: without it the table owner (the role running migrations) would bypass the policy.
ALTER TABLE "document_sequences" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invoice_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invoices" FORCE ROW LEVEL SECURITY;
