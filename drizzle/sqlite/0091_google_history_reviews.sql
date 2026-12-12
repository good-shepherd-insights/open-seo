CREATE TABLE `ga4_daily` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`landing_page` text NOT NULL,
	`sessions` integer NOT NULL,
	`active_users` integer NOT NULL,
	`engaged_sessions` integer NOT NULL,
	`key_events` real NOT NULL,
	`fetched_at` text NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `landing_page`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `gsc_daily` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`page` text NOT NULL,
	`query` text NOT NULL,
	`clicks` integer NOT NULL,
	`impressions` integer NOT NULL,
	`ctr` real NOT NULL,
	`position` real NOT NULL,
	`fetched_at` text NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `page`, `query`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `business_reviews` (
	`project_id` text NOT NULL,
	`review_id` text NOT NULL,
	`cid` text,
	`place_id` text,
	`business_title` text,
	`rating` real,
	`text` text,
	`author` text,
	`published_at` text,
	`owner_answer` text,
	`owner_answered_at` text,
	`first_seen_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	PRIMARY KEY(`project_id`, `review_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `business_reviews_cid_idx` ON `business_reviews` (`project_id`,`cid`);