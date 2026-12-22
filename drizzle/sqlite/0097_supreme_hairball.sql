PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_write_locks` (
	`key` text PRIMARY KEY NOT NULL,
	`project_id` text,
	`locked_until` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_write_locks`("key", "project_id", "locked_until") SELECT "key", "project_id", "locked_until" FROM `write_locks`;--> statement-breakpoint
DROP TABLE `write_locks`;--> statement-breakpoint
ALTER TABLE `__new_write_locks` RENAME TO `write_locks`;--> statement-breakpoint
PRAGMA foreign_keys=ON;