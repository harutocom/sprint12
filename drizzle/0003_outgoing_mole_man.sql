ALTER TABLE "push_subscriptions" ADD COLUMN "morning_hour" integer DEFAULT 8 NOT NULL;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD COLUMN "evening_hour" integer DEFAULT 22 NOT NULL;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD COLUMN "wam_hour" integer DEFAULT 20 NOT NULL;