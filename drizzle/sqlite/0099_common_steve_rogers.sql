CREATE TABLE `action_plan_findings` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`card` text NOT NULL,
	`text` text NOT NULL,
	`created_at` text NOT NULL,
	`created_by_user_id` text,
	`done_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `action_plan_findings_project_idx` ON `action_plan_findings` (`project_id`);