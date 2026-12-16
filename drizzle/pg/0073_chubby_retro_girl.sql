CREATE TABLE "google_grant_reconnects" (
	"user_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"account_id" text NOT NULL,
	"reconnect_required_at" text NOT NULL,
	CONSTRAINT "google_grant_reconnects_user_id_provider_id_account_id_pk" PRIMARY KEY("user_id","provider_id","account_id")
);
--> statement-breakpoint
ALTER TABLE "bing_connections" ADD COLUMN "reconnect_required_at" text;--> statement-breakpoint
ALTER TABLE "google_grant_reconnects" ADD CONSTRAINT "google_grant_reconnects_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;