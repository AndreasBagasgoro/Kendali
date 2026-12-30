import { and, asc, desc, eq } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { habitSchedulesTable } from '../schema/habit_schedule.schema';
import { habitsTable } from '../schema/habits.schema';

export type Habit = typeof habitsTable.$inferSelect;
export type NewHabit = typeof habitsTable.$inferInsert;
export type HabitSchedule = typeof habitSchedulesTable.$inferSelect;
export type NewHabitSchedule = typeof habitSchedulesTable.$inferInsert;

/** Semua habit pengguna, atau satu saja bila `habitId` diisi. */
export async function findHabits(userId: string, habitId?: string, executor: DbExecutor = db): Promise<Habit[]> {
  return executor
    .select()
    .from(habitsTable)
    .where(and(eq(habitsTable.userId, userId), habitId ? eq(habitsTable.habitId, habitId) : undefined))
    .orderBy(asc(habitsTable.createdAt), asc(habitsTable.habitId));
}

export async function findIdByRequestId(userId: string, clientRequestId: string): Promise<string | null> {
  const [habit] = await db
    .select({ habitId: habitsTable.habitId })
    .from(habitsTable)
    .where(and(eq(habitsTable.userId, userId), eq(habitsTable.clientRequestId, clientRequestId)));
  return habit?.habitId ?? null;
}

/** Mengunci habit sampai transaksi database selesai. */
export async function lockHabit(userId: string, habitId: string, tx: DbExecutor): Promise<Habit | null> {
  const [habit] = await tx
    .select()
    .from(habitsTable)
    .where(and(eq(habitsTable.userId, userId), eq(habitsTable.habitId, habitId)))
    .for('update');
  return habit ?? null;
}

export async function insertHabit(data: NewHabit, tx: DbExecutor): Promise<Habit> {
  const [habit] = await tx.insert(habitsTable).values(data).returning();
  return habit;
}

export async function updateHabit(
  habitId: string,
  data: Partial<Pick<Habit, 'name' | 'icon' | 'isArchived'>>,
  tx: DbExecutor,
): Promise<void> {
  await tx.update(habitsTable).set(data).where(eq(habitsTable.habitId, habitId));
}

export async function deleteHabit(habitId: string, tx: DbExecutor): Promise<void> {
  await tx.delete(habitsTable).where(eq(habitsTable.habitId, habitId));
}

export async function findSchedules(
  userId: string,
  habitId?: string,
  executor: DbExecutor = db,
): Promise<HabitSchedule[]> {
  return executor
    .select()
    .from(habitSchedulesTable)
    .where(
      and(eq(habitSchedulesTable.userId, userId), habitId ? eq(habitSchedulesTable.habitId, habitId) : undefined),
    )
    .orderBy(asc(habitSchedulesTable.startsOn));
}

export async function findLatestSchedule(habitId: string, tx: DbExecutor): Promise<HabitSchedule> {
  const [schedule] = await tx
    .select()
    .from(habitSchedulesTable)
    .where(eq(habitSchedulesTable.habitId, habitId))
    .orderBy(desc(habitSchedulesTable.startsOn))
    .limit(1);
  return schedule;
}

export async function insertSchedule(data: NewHabitSchedule, tx: DbExecutor): Promise<HabitSchedule> {
  const [schedule] = await tx.insert(habitSchedulesTable).values(data).returning();
  return schedule;
}

export async function updateSchedule(
  scheduleId: string,
  data: Partial<Pick<HabitSchedule, 'endsOn' | 'days' | 'timesPerWeek'>>,
  tx: DbExecutor,
): Promise<HabitSchedule> {
  const [schedule] = await tx
    .update(habitSchedulesTable)
    .set(data)
    .where(eq(habitSchedulesTable.scheduleId, scheduleId))
    .returning();
  return schedule;
}
