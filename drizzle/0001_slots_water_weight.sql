CREATE TABLE "water_log" (
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"glasses" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "water_log_user_id_date_pk" PRIMARY KEY("user_id","date")
);
--> statement-breakpoint
CREATE TABLE "weight_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"weight_kg" real NOT NULL,
	"logged_at" timestamp with time zone DEFAULT now() NOT NULL,
	"logged_date" date NOT NULL
);
--> statement-breakpoint
ALTER TABLE "food_entries" ADD COLUMN "meal_slot" text;--> statement-breakpoint
ALTER TABLE "water_log" ADD CONSTRAINT "water_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weight_entries" ADD CONSTRAINT "weight_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_weight_user_date" ON "weight_entries" USING btree ("user_id","logged_date");