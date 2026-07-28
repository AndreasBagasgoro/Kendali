CREATE TYPE "provider" AS ENUM('password', 'google');--> statement-breakpoint
CREATE TYPE "account_type" AS ENUM('cash', 'bank', 'ewallet', 'other');--> statement-breakpoint
CREATE TYPE "category_type" AS ENUM('income', 'expense');--> statement-breakpoint
CREATE TYPE "transaction_type" AS ENUM('income', 'expense', 'transfer_out', 'transfer_in');--> statement-breakpoint
CREATE TYPE "budget_period" AS ENUM('monthly', 'yearly');--> statement-breakpoint
CREATE TABLE "users" (
	"user_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"email" varchar(255) NOT NULL UNIQUE,
	"name" varchar(120) NOT NULL,
	"avatar_url" text NOT NULL,
	"currency" varchar(10) DEFAULT 'IDR' NOT NULL,
	"timezone" varchar(50) DEFAULT 'Asia/Jakarta' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth" (
	"auth_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"provider" "provider" NOT NULL,
	"provider_user_id" varchar(50),
	"password_hash" varchar(50),
	"email_at_provider" varchar(50),
	"is_email_verified_by_provider" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"account_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"type" "account_type" NOT NULL,
	"initial_balance" numeric(15,2) DEFAULT '0' NOT NULL,
	"current_balance" numeric(15,2) DEFAULT '0' NOT NULL,
	"currency" varchar(10) DEFAULT 'IDR' NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"category_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"type" "category_type" NOT NULL,
	"icon" varchar(50),
	"color" varchar(20),
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"transaction_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"category_id" uuid,
	"type" "transaction_type" NOT NULL,
	"amount" numeric(15,2) NOT NULL,
	"fee_amount" numeric(15,2) DEFAULT '0' NOT NULL,
	"note" text,
	"tx_date" date NOT NULL,
	"tags" jsonb DEFAULT '[]',
	"created_from_recurring_id" uuid,
	"transfer_pair_id" uuid,
	"to_account_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"budget_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"period" "budget_period" DEFAULT 'monthly'::"budget_period" NOT NULL,
	"amount_limit" numeric(15,2) NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
