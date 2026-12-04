CREATE TABLE "tenant_branding" (
	"tenant_id" text PRIMARY KEY NOT NULL,
	"logo_url" text,
	"logo_key" text,
	"color_primary" text,
	"color_on_primary" text,
	"color_table_row_band" text,
	"color_muted_text" text,
	"title" text,
	"display_name" text,
	"email" text,
	"phone" text,
	"address" text,
	"legal_name" text,
	"tax_id" text,
	"social" text,
	"footer_title" text,
	"footer_subtitle" text,
	"footer_contact" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"locale" text DEFAULT 'es' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_branding_logo_check" CHECK ((logo_url IS NULL) = (logo_key IS NULL)),
	CONSTRAINT "tenant_branding_locale_check" CHECK (locale IN ('es', 'en'))
);
--> statement-breakpoint
ALTER TABLE "tenant_branding" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tenant_branding" ADD CONSTRAINT "tenant_branding_tenant_id_organization_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_branding_tenant_read" ON "tenant_branding" AS PERMISSIVE FOR SELECT TO public USING (tenant_id = current_setting('app.tenant_id', true));
--> statement-breakpoint
-- drizzle-kit does not emit FORCE: see db/rls/policy.ts.
ALTER TABLE "tenant_branding" FORCE ROW LEVEL SECURITY;