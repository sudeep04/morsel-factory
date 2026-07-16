ALTER TABLE "profiles" ADD COLUMN "weekly_schedule" text;--> statement-breakpoint
ALTER TABLE "supplements" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;