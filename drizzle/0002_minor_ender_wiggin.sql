ALTER TYPE "public"."flow_step_type" ADD VALUE 'condition';--> statement-breakpoint
ALTER TYPE "public"."flow_step_type" ADD VALUE 'create_task';--> statement-breakpoint
ALTER TYPE "public"."message_status" ADD VALUE 'pending_approval' BEFORE 'sent';--> statement-breakpoint
ALTER TYPE "public"."message_status" ADD VALUE 'delivered' BEFORE 'failed';--> statement-breakpoint
ALTER TYPE "public"."message_status" ADD VALUE 'opened' BEFORE 'failed';--> statement-breakpoint
ALTER TYPE "public"."message_status" ADD VALUE 'replied' BEFORE 'failed';--> statement-breakpoint
ALTER TABLE "flow_run" ADD COLUMN "current_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "flow_run" ADD COLUMN "next_run_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "approved_by" text;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;