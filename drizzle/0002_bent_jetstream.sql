CREATE TABLE `transfers` (
	`id` text PRIMARY KEY NOT NULL,
	`connection_id` text NOT NULL,
	`brale_account_id` text NOT NULL,
	`status` text NOT NULL,
	`amount_value` text NOT NULL,
	`amount_currency` text NOT NULL,
	`source_json` text NOT NULL,
	`destination_json` text NOT NULL,
	`automation_id` text,
	`note` text,
	`failure` text,
	`composer_run_id` text,
	`composer_workflow_id` text,
	`composer_step_type` text,
	`brale_created_at` text NOT NULL,
	`brale_updated_at` text NOT NULL,
	`synced_at` text NOT NULL
);
