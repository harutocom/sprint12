CREATE TABLE "study_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"subject_id" integer NOT NULL,
	"date" text NOT NULL,
	"minutes" integer NOT NULL,
	"memo" text DEFAULT '' NOT NULL,
	"next_note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_subjects" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"weekly_goal_minutes" integer DEFAULT 180 NOT NULL,
	"next_note" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "study_logs" ADD CONSTRAINT "study_logs_subject_id_study_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."study_subjects"("id") ON DELETE cascade ON UPDATE no action;