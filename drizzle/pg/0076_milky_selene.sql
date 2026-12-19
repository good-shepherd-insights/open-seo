CREATE TABLE "zitadel_grants" (
	"grant_id" text PRIMARY KEY NOT NULL,
	"zitadel_user_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zitadel_organizations" (
	"zitadel_org_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	CONSTRAINT "zitadel_organizations_organization_id_unique" UNIQUE("organization_id")
);
--> statement-breakpoint
ALTER TABLE "zitadel_organizations" ADD CONSTRAINT "zitadel_organizations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;