CREATE TABLE `agent_session` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`status` text NOT NULL,
	`model` text,
	`provider` text,
	`prompt_tokens` integer DEFAULT 0 NOT NULL,
	`completion_tokens` integer DEFAULT 0 NOT NULL,
	`total_tokens` integer DEFAULT 0 NOT NULL,
	`cost_microcents` integer DEFAULT 0 NOT NULL,
	`duration_ms` integer,
	`step_count` integer DEFAULT 0 NOT NULL,
	`slack_channel_id` text,
	`slack_thread_ts` text,
	`slack_user_id` text,
	`ticket_key` text,
	`tool_usage` text,
	`error_message` text,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `agent_session_org_idx` ON `agent_session` (`organization_id`);--> statement-breakpoint
CREATE INDEX `agent_session_org_started_idx` ON `agent_session` (`organization_id`,`started_at`);