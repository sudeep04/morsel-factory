CREATE TABLE "strategy_chats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"wod_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "strategy_chats" ADD CONSTRAINT "strategy_chats_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strategy_chats" ADD CONSTRAINT "strategy_chats_wod_id_wods_id_fk" FOREIGN KEY ("wod_id") REFERENCES "public"."wods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_strategy_chats_user_wod" ON "strategy_chats" USING btree ("user_id","wod_id");