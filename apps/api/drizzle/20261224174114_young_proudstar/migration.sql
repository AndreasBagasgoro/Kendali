CREATE TYPE "goal_status" AS ENUM('active', 'achieved', 'abandoned');--> statement-breakpoint
CREATE TYPE "status" AS ENUM('pending', 'completed');--> statement-breakpoint
CREATE TYPE "frequency_type" AS ENUM('daily', 'weekly', 'custom_days');--> statement-breakpoint
CREATE TYPE "habit_log_status" AS ENUM('done', 'skipped', 'missed');--> statement-breakpoint
CREATE TYPE "notification_type" AS ENUM('budget_warning', 'goal_deadline_near', 'goal_achieved', 'habit_reminder', 'transaction_created', 'welcome', 'system');--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"refresh_token_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL UNIQUE,
	"issued_at" timestamp DEFAULT now(),
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp,
	"replaced_by_token_id" uuid UNIQUE,
	"user_agent" text,
	"ip_addres" text
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"goal_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"target_amount" numeric(15,2) NOT NULL,
	"current_amount" numeric(15,2) DEFAULT '0' NOT NULL,
	"deadline" date,
	"linked_account_id" uuid,
	"status" "goal_status" DEFAULT 'active'::"goal_status" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_milestones" (
	"milestone_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"target_amount" numeric(15,2) NOT NULL,
	"target_date" date,
	"status" "status" DEFAULT 'pending'::"status" NOT NULL,
	"achieved_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_contributions" (
	"contribution_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"amount" numeric(15,2) NOT NULL,
	"contributed_at" timestamp DEFAULT now() NOT NULL,
	"note" text,
	"related_transaction_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habits" (
	"habid_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"frequecny_type" "frequency_type" NOT NULL,
	"target_days" jsonb DEFAULT '[]',
	"reminder_time" time,
	"color" text,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "habit_logs" (
	"habit_log_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"habit_id" uuid NOT NULL,
	"log_date" date NOT NULL,
	"status" "habit_log_status" NOT NULL,
	"text" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"notification_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"type" "notification_type" NOT NULL,
	"title" varchar(150) NOT NULL,
	"message" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"related_entity_type" varchar(50),
	"related_entity_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_event" (
	"analytics_event_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"event" text NOT NULL,
	"payload" jsonb NOT NULL,
	"occured_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_category_trends" (
	"analytics_category_trends_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"period_month" text NOT NULL,
	"total_amount" numeric DEFAULT '0' NOT NULL,
	"transaction_count" integer DEFAULT 0 NOT NULL,
	"avg_amount" numeric,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytocs_habit_trends" (
	"analytics_habit_trend_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"habit_id" uuid NOT NULL,
	"period_month" text NOT NULL,
	"done_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"missed_count" integer DEFAULT 0 NOT NULL,
	"consistency_rate" numeric,
	"longest_streak_in_period" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_daily_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"snapshot_date" date NOT NULL,
	"total_income" numeric DEFAULT '0' NOT NULL,
	"total_expense" numeric DEFAULT '0' NOT NULL,
	"net_worth" numeric DEFAULT '0' NOT NULL,
	"habits_done_count" integer DEFAULT 0 NOT NULL,
	"habit_target_count" integer DEFAULT 0 NOT NULL,
	"computed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytic_monthly_snapshots" (
	"monthly_snapshot_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"period_month" text NOT NULL,
	"total_income" numeric DEFAULT '0' NOT NULL,
	"total_expense" numeric DEFAULT '0' NOT NULL,
	"net_savings" numeric DEFAULT '0' NOT NULL,
	"savings_rate" numeric,
	"top_expense_category" uuid,
	"budget_adherence_rate" numeric,
	"avg_habit_consistency_rate" numeric,
	"goals_total_contributed" numeric DEFAULT '0',
	"computed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth" ALTER COLUMN "password_hash" SET DATA TYPE varchar(255) USING "password_hash"::varchar(255);