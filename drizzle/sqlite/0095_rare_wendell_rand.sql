CREATE TABLE `google_grant_reconnects` (
	`user_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`account_id` text NOT NULL,
	`reconnect_required_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `provider_id`, `account_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `bing_connections` ADD `reconnect_required_at` text;