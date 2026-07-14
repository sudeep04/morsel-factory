CREATE TABLE "day_targets" (
	"user_id" text NOT NULL,
	"day_type" text NOT NULL,
	"calories" integer NOT NULL,
	"protein_g" integer NOT NULL,
	"carbs_g" integer NOT NULL,
	"fat_g" integer NOT NULL,
	CONSTRAINT "day_targets_user_id_day_type_pk" PRIMARY KEY("user_id","day_type")
);
--> statement-breakpoint
ALTER TABLE "training_days" ADD COLUMN "day_type" text DEFAULT 'training' NOT NULL;--> statement-breakpoint
ALTER TABLE "day_targets" ADD CONSTRAINT "day_targets_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" DROP COLUMN "training_up_kcal";--> statement-breakpoint
ALTER TABLE "profiles" DROP COLUMN "rest_down_kcal";