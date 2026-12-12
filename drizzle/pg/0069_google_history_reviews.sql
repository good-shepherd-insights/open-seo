CREATE TABLE "ga4_daily" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"landing_page" text NOT NULL,
	"sessions" integer NOT NULL,
	"active_users" integer NOT NULL,
	"engaged_sessions" integer NOT NULL,
	"key_events" double precision NOT NULL,
	"fetched_at" text NOT NULL,
	CONSTRAINT "ga4_daily_project_id_date_landing_page_pk" PRIMARY KEY("project_id","date","landing_page")
);
--> statement-breakpoint
CREATE TABLE "gsc_daily" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"page" text NOT NULL,
	"query" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"ctr" double precision NOT NULL,
	"position" double precision NOT NULL,
	"fetched_at" text NOT NULL,
	CONSTRAINT "gsc_daily_project_id_date_page_query_pk" PRIMARY KEY("project_id","date","page","query")
);
--> statement-breakpoint
CREATE TABLE "business_reviews" (
	"project_id" text NOT NULL,
	"review_id" text NOT NULL,
	"cid" text,
	"place_id" text,
	"business_title" text,
	"rating" double precision,
	"text" text,
	"author" text,
	"published_at" text,
	"owner_answer" text,
	"owner_answered_at" text,
	"first_seen_at" text NOT NULL,
	"last_seen_at" text NOT NULL,
	CONSTRAINT "business_reviews_project_id_review_id_pk" PRIMARY KEY("project_id","review_id")
);
--> statement-breakpoint
ALTER TABLE "ga4_daily" ADD CONSTRAINT "ga4_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gsc_daily" ADD CONSTRAINT "gsc_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_reviews" ADD CONSTRAINT "business_reviews_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "business_reviews_cid_idx" ON "business_reviews" USING btree ("project_id","cid");