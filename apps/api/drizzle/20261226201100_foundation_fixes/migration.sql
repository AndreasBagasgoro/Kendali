CREATE TYPE "recurring_frequency" AS ENUM('daily', 'weekly', 'monthly', 'yearly');--> statement-breakpoint
CREATE TYPE "recurring_type" AS ENUM('income', 'expense', 'transfer');--> statement-breakpoint
ALTER TYPE "provider" ADD VALUE 'apple';--> statement-breakpoint
CREATE TABLE "recurring_transactions" (
	"recurring_transaction_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"to_account_id" uuid,
	"category_id" uuid,
	"amount" numeric(15,2) NOT NULL,
	"type" "recurring_type" NOT NULL,
	"frequency" "recurring_frequency" NOT NULL,
	"next_run_at" timestamp NOT NULL,
	"last_run_at" timestamp,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "analytocs_habit_trends" RENAME TO "analytics_habit_trends";--> statement-breakpoint
ALTER TABLE "refresh_tokens" RENAME COLUMN "ip_addres" TO "ip_address";--> statement-breakpoint
ALTER TABLE "habits" RENAME COLUMN "habid_id" TO "habit_id";--> statement-breakpoint
ALTER TABLE "habits" RENAME COLUMN "frequecny_type" TO "frequency_type";--> statement-breakpoint
ALTER TABLE "analytics_category_trends" ADD PRIMARY KEY ("analytics_category_trends_id");--> statement-breakpoint
ALTER TABLE "analytic_monthly_snapshots" ADD PRIMARY KEY ("monthly_snapshot_id");--> statement-breakpoint
ALTER TABLE "auth" ALTER COLUMN "provider_user_id" SET DATA TYPE varchar(255) USING "provider_user_id"::varchar(255);--> statement-breakpoint
ALTER TABLE "auth" ALTER COLUMN "email_at_provider" SET DATA TYPE varchar(255) USING "email_at_provider"::varchar(255);--> statement-breakpoint
CREATE UNIQUE INDEX "auth_user_provider_unique" ON "auth" ("user_id","provider");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_provider_user_unique" ON "auth" ("provider","provider_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "budgets_category_period_unique" ON "budgets" ("user_id","category_id","period","period_start");--> statement-breakpoint
CREATE UNIQUE INDEX "habit_logs_habit_date_unique" ON "habit_logs" ("habit_id","log_date");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_category_trends_unique" ON "analytics_category_trends" ("user_id","category_id","period_month");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_habit_trends_unique" ON "analytics_habit_trends" ("user_id","habit_id","period_month");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_daily_snapshots_unique" ON "analytics_daily_snapshots" ("user_id","snapshot_date");--> statement-breakpoint
CREATE UNIQUE INDEX "analytic_monthly_snapshots_unique" ON "analytic_monthly_snapshots" ("user_id","period_month");--> statement-breakpoint
ALTER TABLE "auth" ADD CONSTRAINT "auth_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_ZZLRbJJfsZOA_fkey" FOREIGN KEY ("replaced_by_token_id") REFERENCES "refresh_tokens"("refresh_token_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_accounts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("account_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_id_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("category_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_LQscqLv0KHtM_fkey" FOREIGN KEY ("created_from_recurring_id") REFERENCES "recurring_transactions"("recurring_transaction_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_to_account_id_accounts_account_id_fkey" FOREIGN KEY ("to_account_id") REFERENCES "accounts"("account_id");--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_category_id_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("category_id");--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_account_id_accounts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("account_id");--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_to_account_id_accounts_account_id_fkey" FOREIGN KEY ("to_account_id") REFERENCES "accounts"("account_id");--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD CONSTRAINT "recurring_transactions_category_id_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("category_id");--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_linked_account_id_accounts_account_id_fkey" FOREIGN KEY ("linked_account_id") REFERENCES "accounts"("account_id");--> statement-breakpoint
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_goal_id_goals_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("goal_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_goal_id_goals_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("goal_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_seNnAoh6yBbX_fkey" FOREIGN KEY ("related_transaction_id") REFERENCES "transactions"("transaction_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "habit_logs" ADD CONSTRAINT "habit_logs_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "habit_logs" ADD CONSTRAINT "habit_logs_habit_id_habits_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("habit_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_event" ADD CONSTRAINT "analytics_event_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_category_trends" ADD CONSTRAINT "analytics_category_trends_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_category_trends" ADD CONSTRAINT "analytics_category_trends_FVQrDOO2gpI1_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("category_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_habit_trends" ADD CONSTRAINT "analytics_habit_trends_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_habit_trends" ADD CONSTRAINT "analytics_habit_trends_habit_id_habits_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("habit_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytics_daily_snapshots" ADD CONSTRAINT "analytics_daily_snapshots_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "analytic_monthly_snapshots" ADD CONSTRAINT "analytic_monthly_snapshots_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;