CREATE TYPE "debt_direction" AS ENUM('receivable', 'payable');--> statement-breakpoint
CREATE TYPE "debt_payment_kind" AS ENUM('payment', 'forgiven');--> statement-breakpoint
ALTER TYPE "transaction_type" ADD VALUE 'debt_in';--> statement-breakpoint
ALTER TYPE "transaction_type" ADD VALUE 'debt_out';--> statement-breakpoint
CREATE TABLE "contacts" (
	"contact_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split_bills" (
	"split_bill_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"title" varchar(100) NOT NULL,
	"total" numeric(15,2) NOT NULL,
	"tx_date" date NOT NULL,
	"payer_contact_id" uuid,
	"client_request_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "split_bills_total_positive" CHECK ("total" > 0)
);
--> statement-breakpoint
CREATE TABLE "split_participants" (
	"participant_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"split_bill_id" uuid NOT NULL,
	"contact_id" uuid,
	"amount" numeric(15,2) NOT NULL,
	CONSTRAINT "split_participants_amount_not_negative" CHECK ("amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "debt_payments" (
	"payment_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"debt_id" uuid NOT NULL,
	"kind" "debt_payment_kind" NOT NULL,
	"amount" numeric(15,2) NOT NULL,
	"tx_date" date NOT NULL,
	"client_request_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "debt_payments_amount_positive" CHECK ("amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "debts" (
	"debt_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"direction" "debt_direction" NOT NULL,
	"amount" numeric(15,2) NOT NULL,
	"tx_date" date NOT NULL,
	"due_date" date,
	"note" text,
	"split_bill_id" uuid,
	"client_request_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "debts_amount_positive" CHECK ("amount" > 0),
	CONSTRAINT "debts_due_date_valid" CHECK ("due_date" >= "tx_date")
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "debt_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "debt_payment_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "split_bill_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ALTER COLUMN "account_id" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "transactions_debt_idx" ON "transactions" ("debt_id");--> statement-breakpoint
CREATE INDEX "transactions_debt_payment_idx" ON "transactions" ("debt_payment_id");--> statement-breakpoint
CREATE INDEX "transactions_split_idx" ON "transactions" ("split_bill_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contacts_name_unique" ON "contacts" ("user_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "split_bills_client_request_unique" ON "split_bills" ("user_id","client_request_id");--> statement-breakpoint
CREATE INDEX "split_bills_payer_idx" ON "split_bills" ("payer_contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "split_participants_contact_unique" ON "split_participants" ("split_bill_id","contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "split_participants_me_unique" ON "split_participants" ("split_bill_id") WHERE "contact_id" IS NULL;--> statement-breakpoint
CREATE INDEX "split_participants_user_idx" ON "split_participants" ("user_id");--> statement-breakpoint
CREATE INDEX "split_participants_contact_idx" ON "split_participants" ("contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "debt_payments_client_request_unique" ON "debt_payments" ("user_id","client_request_id");--> statement-breakpoint
CREATE INDEX "debt_payments_debt_idx" ON "debt_payments" ("debt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "debts_client_request_unique" ON "debts" ("user_id","client_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "debts_split_contact_unique" ON "debts" ("split_bill_id","contact_id");--> statement-breakpoint
CREATE INDEX "debts_user_idx" ON "debts" ("user_id");--> statement-breakpoint
CREATE INDEX "debts_contact_idx" ON "debts" ("contact_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_debt_id_debts_debt_id_fkey" FOREIGN KEY ("debt_id") REFERENCES "debts"("debt_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_debt_payment_id_debt_payments_payment_id_fkey" FOREIGN KEY ("debt_payment_id") REFERENCES "debt_payments"("payment_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_split_bill_id_split_bills_split_bill_id_fkey" FOREIGN KEY ("split_bill_id") REFERENCES "split_bills"("split_bill_id");--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "split_bills" ADD CONSTRAINT "split_bills_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "split_bills" ADD CONSTRAINT "split_bills_payer_contact_id_contacts_contact_id_fkey" FOREIGN KEY ("payer_contact_id") REFERENCES "contacts"("contact_id");--> statement-breakpoint
ALTER TABLE "split_participants" ADD CONSTRAINT "split_participants_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "split_participants" ADD CONSTRAINT "split_participants_split_bill_id_split_bills_split_bill_id_fkey" FOREIGN KEY ("split_bill_id") REFERENCES "split_bills"("split_bill_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "split_participants" ADD CONSTRAINT "split_participants_contact_id_contacts_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("contact_id");--> statement-breakpoint
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_debt_id_debts_debt_id_fkey" FOREIGN KEY ("debt_id") REFERENCES "debts"("debt_id");--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_contact_id_contacts_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("contact_id");--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_split_bill_id_split_bills_split_bill_id_fkey" FOREIGN KEY ("split_bill_id") REFERENCES "split_bills"("split_bill_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_required" CHECK ("account_id" IS NOT NULL OR "type" IN ('income', 'expense'));