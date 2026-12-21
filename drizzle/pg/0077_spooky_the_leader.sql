CREATE TABLE "action_plan_findings" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"card" text NOT NULL,
	"text" text NOT NULL,
	"created_at" text NOT NULL,
	"created_by_user_id" text,
	"done_at" text
);
--> statement-breakpoint
ALTER TABLE "action_plan_findings" ADD CONSTRAINT "action_plan_findings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_plan_findings" ADD CONSTRAINT "action_plan_findings_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "action_plan_findings_project_idx" ON "action_plan_findings" USING btree ("project_id");