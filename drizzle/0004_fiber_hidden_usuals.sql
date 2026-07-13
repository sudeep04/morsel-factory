CREATE TABLE "hidden_usuals" (
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"quantity" text NOT NULL,
	CONSTRAINT "hidden_usuals_user_id_name_quantity_pk" PRIMARY KEY("user_id","name","quantity")
);
--> statement-breakpoint
ALTER TABLE "food_entries" ADD COLUMN "fiber_g" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "hidden_usuals" ADD CONSTRAINT "hidden_usuals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;