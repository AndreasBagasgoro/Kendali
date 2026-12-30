import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { habitLogsTable } from '../schema/habit_log.schema';
import type { Log } from '../service/progress';

export interface LogFilter {
  habitId?: string;
  from?: string;
  to?: string;
}

export async function findLogs(
  userId: string,
  { habitId, from, to }: LogFilter = {},
  executor: DbExecutor = db,
): Promise<(Log & { habitId: string })[]> {
  return executor
    .select({
      habitId: habitLogsTable.habitId,
      date: habitLogsTable.logDate,
      status: sql<Log['status']>`${habitLogsTable.status}`,
    })
    .from(habitLogsTable)
    .where(
      and(
        eq(habitLogsTable.userId, userId),
        habitId ? eq(habitLogsTable.habitId, habitId) : undefined,
        from ? gte(habitLogsTable.logDate, from) : undefined,
        to ? lte(habitLogsTable.logDate, to) : undefined,
      ),
    );
}

export async function hasLogs(habitId: string, tx: DbExecutor): Promise<boolean> {
  const rows = await tx
    .select({ date: habitLogsTable.logDate })
    .from(habitLogsTable)
    .where(eq(habitLogsTable.habitId, habitId))
    .limit(1);
  return rows.length > 0;
}

/** Satu log per habit per hari: yang sudah ada diganti statusnya. */
export async function saveLog(
  { userId, habitId, date, status }: Log & { userId: string; habitId: string },
  tx: DbExecutor,
): Promise<void> {
  await tx
    .insert(habitLogsTable)
    .values({ userId, habitId, logDate: date, status })
    .onConflictDoUpdate({ target: [habitLogsTable.habitId, habitLogsTable.logDate], set: { status } });
}

export async function deleteLog(habitId: string, date: string, tx: DbExecutor): Promise<void> {
  await tx.delete(habitLogsTable).where(and(eq(habitLogsTable.habitId, habitId), eq(habitLogsTable.logDate, date)));
}
