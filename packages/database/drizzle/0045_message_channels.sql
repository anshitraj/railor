-- Where a person can get rate-target alerts besides email: a Telegram chat or a
-- WhatsApp account they connected themselves. Additive only: a new table, so it
-- can be applied before the code that uses it is deployed.
CREATE TABLE IF NOT EXISTS "message_channels" (
 "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
 "channel" text NOT NULL,
 "address" text NOT NULL,
 "connected_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "message_channels_pk" PRIMARY KEY ("user_id","channel"),
 CONSTRAINT "message_channels_channel_check" CHECK ("channel" in ('telegram','whatsapp'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "message_channels_address_idx" ON "message_channels" ("channel","address");
