CREATE TYPE "public"."client_document_type" AS ENUM('national_id', 'passport', 'tax_id');--> statement-breakpoint
CREATE TYPE "public"."client_gender" AS ENUM('female', 'male', 'other');--> statement-breakpoint
CREATE TYPE "public"."client_type" AS ENUM('natural', 'legal');--> statement-breakpoint
CREATE TYPE "public"."phone_type" AS ENUM('mobile', 'home', 'work');--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "client_type" "client_type" DEFAULT 'natural' NOT NULL;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "last_name" text;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "full_name" text GENERATED ALWAYS AS ("name" || coalesce(' ' || "last_name", '')) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "document_type" "client_document_type";--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "document_number" text;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "birth_date" date;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "gender" "client_gender";--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "phone_type" "phone_type";--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_legal_fields_check" CHECK (client_type = 'natural' OR (last_name IS NULL AND birth_date IS NULL AND gender IS NULL));--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_document_type_check" CHECK (document_type IS NULL OR (client_type = 'legal') = (document_type = 'tax_id'));