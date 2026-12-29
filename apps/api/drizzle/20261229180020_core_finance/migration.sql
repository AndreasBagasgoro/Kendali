ALTER TYPE "transaction_type" ADD VALUE 'adjustment_in';--> statement-breakpoint
ALTER TYPE "transaction_type" ADD VALUE 'adjustment_out';--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
CREATE INDEX "accounts_user_idx" ON "accounts" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "categories_name_unique" ON "categories" ("user_id","type",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_client_request_unique" ON "transactions" ("user_id","client_request_id");--> statement-breakpoint
CREATE INDEX "transactions_history_idx" ON "transactions" ("user_id","tx_date" DESC,"created_at" DESC,"transaction_id" DESC);--> statement-breakpoint
CREATE INDEX "transactions_account_idx" ON "transactions" ("account_id");--> statement-breakpoint
CREATE INDEX "transactions_category_idx" ON "transactions" ("category_id");--> statement-breakpoint
CREATE INDEX "transactions_pair_idx" ON "transactions" ("transfer_pair_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_amount_positive" CHECK ("amount" > 0);--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_fee_not_negative" CHECK ("fee_amount" >= 0);--> statement-breakpoint
-- Kategori bawaan untuk pengguna yang mendaftar sebelum fitur keuangan ada.
INSERT INTO "categories" ("user_id", "name", "type", "icon", "is_default")
SELECT u."user_id", d."name", d."type"::"category_type", d."icon", true
FROM "users" u
CROSS JOIN (VALUES
  ('Makan & minum', 'expense', 'food'),
  ('Transportasi', 'expense', 'transport'),
  ('Belanja', 'expense', 'shopping'),
  ('Tagihan', 'expense', 'bill'),
  ('Kesehatan', 'expense', 'health'),
  ('Hiburan', 'expense', 'fun'),
  ('Pendidikan', 'expense', 'education'),
  ('Lainnya', 'expense', 'other'),
  ('Gaji', 'income', 'salary'),
  ('Bonus', 'income', 'bonus'),
  ('Hadiah', 'income', 'gift'),
  ('Lainnya', 'income', 'other')
) AS d("name", "type", "icon")
WHERE NOT EXISTS (SELECT 1 FROM "categories" c WHERE c."user_id" = u."user_id");
