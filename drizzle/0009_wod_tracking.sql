CREATE TABLE "benchmarks" (
	"user_id" text NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"value_numeric" real,
	"value_text" text NOT NULL,
	"unit" text,
	"achieved_on" date,
	"notes" text,
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "benchmarks_user_id_category_name_pk" PRIMARY KEY("user_id","category","name")
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_user_id_endpoint_pk" PRIMARY KEY("user_id","endpoint")
);
--> statement-breakpoint
CREATE TABLE "wod_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"wod_id" uuid,
	"logged_date" date NOT NULL,
	"result_type" text NOT NULL,
	"score" text NOT NULL,
	"score_seconds" integer,
	"reps" integer,
	"rx" boolean DEFAULT false NOT NULL,
	"loads" jsonb,
	"rpe" smallint,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_id" text NOT NULL,
	"body" text NOT NULL,
	"wod_date" date NOT NULL,
	"send_at" timestamp with time zone,
	"is_wod" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wods_external_id_unique" UNIQUE("external_id")
);
--> statement-breakpoint
CREATE TABLE "workout_strategies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"wod_id" uuid NOT NULL,
	"wod_date" date NOT NULL,
	"content" text,
	"model" text,
	"status" text DEFAULT 'ready' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "workouts_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "weight_unit" text DEFAULT 'kg' NOT NULL;--> statement-breakpoint
ALTER TABLE "benchmarks" ADD CONSTRAINT "benchmarks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wod_scores" ADD CONSTRAINT "wod_scores_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wod_scores" ADD CONSTRAINT "wod_scores_wod_id_wods_id_fk" FOREIGN KEY ("wod_id") REFERENCES "public"."wods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_strategies" ADD CONSTRAINT "workout_strategies_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_strategies" ADD CONSTRAINT "workout_strategies_wod_id_wods_id_fk" FOREIGN KEY ("wod_id") REFERENCES "public"."wods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_wod_scores_user_date" ON "wod_scores" USING btree ("user_id","logged_date");--> statement-breakpoint
CREATE INDEX "idx_wods_date" ON "wods" USING btree ("wod_date");--> statement-breakpoint
CREATE INDEX "idx_strategies_user_date" ON "workout_strategies" USING btree ("user_id","wod_date");