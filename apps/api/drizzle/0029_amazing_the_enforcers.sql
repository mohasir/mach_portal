ALTER TABLE "products" ADD COLUMN "billing_period" text;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD COLUMN "period_type" text;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD COLUMN "period_start" date;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD COLUMN "period_type" text;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD COLUMN "period_start" date;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_billing_period_check" CHECK (billing_period IS NULL OR billing_period IN ('week', 'biweekly', 'month', 'quarter', 'year'));--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_period_check" CHECK ((period_type IS NULL) = (period_start IS NULL));--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_period_check" CHECK ((period_type IS NULL) = (period_start IS NULL));