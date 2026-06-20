ALTER TABLE wallets ADD COLUMN address_type TEXT DEFAULT 'internal';
--> statement-breakpoint
ALTER TABLE wallets ADD COLUMN address TEXT;
--> statement-breakpoint
ALTER TABLE wallets ADD COLUMN transfer_types_json TEXT;
