CREATE TABLE "indexnow_settings" (
	"project_id" text PRIMARY KEY NOT NULL,
	"builder" text NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "indexnow_submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"sent_by" text NOT NULL,
	"source" text NOT NULL,
	"host" text NOT NULL,
	"url_count" integer NOT NULL,
	"urls_json" text NOT NULL,
	"attestation_version" text NOT NULL,
	"attested" boolean NOT NULL,
	"outcome" text NOT NULL,
	"http_status" integer,
	"retry_at" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "google_write_locks" RENAME TO "write_locks";--> statement-breakpoint
ALTER TABLE "google_write_attempts" RENAME COLUMN "user_id" TO "sent_by";--> statement-breakpoint
ALTER TABLE "write_locks" ADD COLUMN "project_id" text;--> statement-breakpoint
ALTER TABLE "indexnow_settings" ADD CONSTRAINT "indexnow_settings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "indexnow_submissions" ADD CONSTRAINT "indexnow_submissions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "indexnow_submissions_host_idx" ON "indexnow_submissions" USING btree ("project_id","host","created_at");