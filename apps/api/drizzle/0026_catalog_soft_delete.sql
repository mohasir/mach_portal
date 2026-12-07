ALTER TABLE "products" DROP CONSTRAINT "products_tenant_name_unique";--> statement-breakpoint
DROP INDEX "products_tenant_sku_uidx";--> statement-breakpoint
ALTER TABLE "option_groups" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "options" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "products_tenant_name_unique" ON "products" USING btree ("tenant_id","name") WHERE "products"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "products_tenant_sku_uidx" ON "products" USING btree ("tenant_id",lower("sku")) WHERE "products"."sku" IS NOT NULL AND "products"."deleted_at" IS NULL;