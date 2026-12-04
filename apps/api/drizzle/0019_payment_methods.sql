-- Payment methods become a catalog per organization.
CREATE TYPE "public"."payment_method_type" AS ENUM('bank', 'wallet', 'cash', 'card', 'check');--> statement-breakpoint
CREATE TABLE "payment_methods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" text NOT NULL,
	"type" "payment_method_type" NOT NULL,
	"name" text NOT NULL,
	"details" jsonb NOT NULL,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_methods" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_tenant_id_organization_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_methods_tenant_name_uidx" ON "payment_methods" USING btree ("tenant_id",lower("name"));--> statement-breakpoint
CREATE POLICY "payment_methods_tenant_isolation" ON "payment_methods" AS PERMISSIVE FOR ALL TO public USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));--> statement-breakpoint
-- Existing roles receive payment_method as the base role templates give it to new organizations:
-- the roles that edit tax rates manage the catalog (enable stays with the owner), the roles that
-- create quotes or register payments read it. Only roles that gained a permission get the version
-- bump.
WITH "granted" AS (
  INSERT INTO "role_permission" ("role_id", "tenant_id", "resource", "action", "scope")
  SELECT p."role_id", p."tenant_id", 'payment_method', c."action", 'all'::"permission_scope"
  FROM "role_permission" p
  CROSS JOIN (VALUES ('create'), ('read'), ('update'), ('disable')) AS c("action")
  WHERE p."resource" = 'tax_rates' AND p."action" = 'update'
  UNION
  SELECT p."role_id", p."tenant_id", 'payment_method', 'read', 'all'::"permission_scope"
  FROM "role_permission" p
  WHERE p."resource" IN ('quote', 'payment') AND p."action" = 'create'
  ON CONFLICT DO NOTHING
  RETURNING "role_id"
)
UPDATE "role" r SET "version" = r."version" + 1, "updated_at" = now()
WHERE r."id" IN (SELECT "role_id" FROM "granted");--> statement-breakpoint
-- drizzle-kit does not emit FORCE: without it the table owner (the role running migrations) would bypass the policy.
ALTER TABLE "payment_methods" FORCE ROW LEVEL SECURITY;
