CREATE TABLE `zitadel_grants` (
	`grant_id` text PRIMARY KEY NOT NULL,
	`zitadel_user_id` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `zitadel_organizations` (
	`zitadel_org_id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `zitadel_organizations_organization_id_unique` ON `zitadel_organizations` (`organization_id`);