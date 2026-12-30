CREATE TABLE "habit_schedules" (
	"schedule_id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"habit_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"days" smallint[],
	"times_per_week" smallint,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "habit_schedules_one_kind" CHECK (num_nonnulls("days", "times_per_week") = 1),
	CONSTRAINT "habit_schedules_days_valid" CHECK (cardinality("days") > 0 AND "days" <@ '{1,2,3,4,5,6,7}'::smallint[]),
	CONSTRAINT "habit_schedules_times_valid" CHECK ("times_per_week" BETWEEN 1 AND 6),
	CONSTRAINT "habit_schedules_period_valid" CHECK ("ends_on" >= "starts_on")
);
--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "icon" varchar(50) NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
ALTER TABLE "habits" DROP COLUMN "frequency_type";--> statement-breakpoint
ALTER TABLE "habits" DROP COLUMN "target_days";--> statement-breakpoint
CREATE UNIQUE INDEX "habits_client_request_unique" ON "habits" ("user_id","client_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "habit_schedules_current_unique" ON "habit_schedules" ("habit_id") WHERE "ends_on" IS NULL;--> statement-breakpoint
CREATE INDEX "habit_schedules_user_idx" ON "habit_schedules" ("user_id");--> statement-breakpoint
CREATE INDEX "habit_schedules_habit_idx" ON "habit_schedules" ("habit_id");--> statement-breakpoint
CREATE INDEX "habit_logs_user_date_idx" ON "habit_logs" ("user_id","log_date");--> statement-breakpoint
ALTER TABLE "habit_schedules" ADD CONSTRAINT "habit_schedules_user_id_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "habit_schedules" ADD CONSTRAINT "habit_schedules_habit_id_habits_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("habit_id") ON DELETE CASCADE;--> statement-breakpoint
DROP TYPE "frequency_type";