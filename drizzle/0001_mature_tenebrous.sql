CREATE TABLE "board_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"year" integer NOT NULL,
	"period" integer NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"locale" text DEFAULT 'ro' NOT NULL,
	"data" jsonb NOT NULL,
	"narrative" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_daily_insight" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day" date NOT NULL,
	"supporter_id" uuid NOT NULL,
	"risk_score" integer NOT NULL,
	"reason_ro" text NOT NULL,
	"reason_en" text NOT NULL,
	"next_action_ro" text NOT NULL,
	"next_action_en" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_daily_insight_unique" UNIQUE("day","supporter_id")
);
--> statement-breakpoint
CREATE TABLE "ai_tag_suggestion" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"supporter_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_tag_suggestion_unique" UNIQUE("supporter_id","kind","value")
);
--> statement-breakpoint
CREATE TABLE "supporter_tag" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"supporter_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"source" text DEFAULT 'ai' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supporter_tag_unique" UNIQUE("supporter_id","kind","value")
);
--> statement-breakpoint
ALTER TABLE "objective" ADD COLUMN "half_reached_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "objective" ADD COLUMN "reached_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "board_report" ADD CONSTRAINT "board_report_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_daily_insight" ADD CONSTRAINT "ai_daily_insight_supporter_id_supporter_id_fk" FOREIGN KEY ("supporter_id") REFERENCES "public"."supporter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_tag_suggestion" ADD CONSTRAINT "ai_tag_suggestion_supporter_id_supporter_id_fk" FOREIGN KEY ("supporter_id") REFERENCES "public"."supporter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_tag_suggestion" ADD CONSTRAINT "ai_tag_suggestion_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supporter_tag" ADD CONSTRAINT "supporter_tag_supporter_id_supporter_id_fk" FOREIGN KEY ("supporter_id") REFERENCES "public"."supporter"("id") ON DELETE cascade ON UPDATE no action;