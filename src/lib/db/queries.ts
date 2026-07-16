import { and, desc, eq, gte, lte, notExists, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  dayTargets,
  foodEntries,
  hiddenUsuals,
  profiles,
  supplementLog,
  supplements,
  trainingDays,
  waterLog,
  weightEntries,
  type DayTargetRow,
  type FoodEntry,
  type Profile,
  type Supplement,
  type WeightEntry,
} from "@/lib/db/schema";
import { addDays } from "@/lib/dates";

export async function getProfile(userId: string): Promise<Profile | null> {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId));
  return rows[0] ?? null;
}

export interface DayTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export async function getDayTotals(userId: string, date: string): Promise<DayTotals> {
  const rows = await db
    .select({
      calories: sql<number>`coalesce(sum(${foodEntries.calories}), 0)::float`,
      proteinG: sql<number>`coalesce(sum(${foodEntries.proteinG}), 0)::float`,
      carbsG: sql<number>`coalesce(sum(${foodEntries.carbsG}), 0)::float`,
      fatG: sql<number>`coalesce(sum(${foodEntries.fatG}), 0)::float`,
      fiberG: sql<number>`coalesce(sum(${foodEntries.fiberG}), 0)::float`,
    })
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), eq(foodEntries.loggedDate, date)));
  return rows[0] ?? { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
}

export async function getDayEntries(userId: string, date: string): Promise<FoodEntry[]> {
  return db
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), eq(foodEntries.loggedDate, date)))
    .orderBy(desc(foodEntries.loggedAt));
}

export interface FrequentFood {
  name: string;
  quantity: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  timesLogged: number;
  lastLogged: string;
}

/**
 * "Favorites" derived from history: identical (name, quantity, macros) rows
 * over the last 30 days collapse into one card, most-repeated first.
 */
export async function getFrequentFoods(userId: string, limit = 24): Promise<FrequentFood[]> {
  return db
    .select({
      name: foodEntries.name,
      quantity: foodEntries.quantity,
      calories: sql<number>`${foodEntries.calories}::float`,
      proteinG: sql<number>`${foodEntries.proteinG}::float`,
      carbsG: sql<number>`${foodEntries.carbsG}::float`,
      fatG: sql<number>`${foodEntries.fatG}::float`,
      fiberG: sql<number>`${foodEntries.fiberG}::float`,
      timesLogged: sql<number>`count(*)::int`,
      lastLogged: sql<string>`max(${foodEntries.loggedAt})::text`,
    })
    .from(foodEntries)
    .where(
      and(
        eq(foodEntries.userId, userId),
        gte(foodEntries.loggedAt, sql`now() - interval '30 days'`),
        notExists(
          db
            .select({ one: sql`1` })
            .from(hiddenUsuals)
            .where(
              and(
                eq(hiddenUsuals.userId, foodEntries.userId),
                eq(hiddenUsuals.name, foodEntries.name),
                eq(hiddenUsuals.quantity, foodEntries.quantity),
              ),
            ),
        ),
      ),
    )
    .groupBy(
      foodEntries.name,
      foodEntries.quantity,
      foodEntries.calories,
      foodEntries.proteinG,
      foodEntries.carbsG,
      foodEntries.fatG,
      foodEntries.fiberG,
    )
    .orderBy(sql`count(*) desc`, sql`max(${foodEntries.loggedAt}) desc`)
    .limit(limit);
}

/** Consecutive days logged, counting back from today (or yesterday if today is empty). */
export async function getStreak(userId: string, today: string): Promise<number> {
  const rows = await db
    .selectDistinct({ date: foodEntries.loggedDate })
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), lte(foodEntries.loggedDate, today)))
    .orderBy(desc(foodEntries.loggedDate))
    .limit(120);
  const dates = new Set(rows.map((r) => r.date));
  let cursor = dates.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (dates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export async function getWaterGlasses(userId: string, date: string): Promise<number> {
  const rows = await db
    .select({ glasses: waterLog.glasses })
    .from(waterLog)
    .where(and(eq(waterLog.userId, userId), eq(waterLog.date, date)));
  return rows[0]?.glasses ?? 0;
}

export interface SupplementWithStatus extends Supplement {
  takenToday: boolean;
}

export async function getSupplementsWithStatus(
  userId: string,
  date: string,
): Promise<SupplementWithStatus[]> {
  const rows = await db
    .select({
      id: supplements.id,
      userId: supplements.userId,
      name: supplements.name,
      sortOrder: supplements.sortOrder,
      createdAt: supplements.createdAt,
      takenToday: sql<boolean>`(${supplementLog.date} is not null)`,
    })
    .from(supplements)
    .leftJoin(
      supplementLog,
      and(
        eq(supplementLog.supplementId, supplements.id),
        eq(supplementLog.userId, userId),
        eq(supplementLog.date, date),
      ),
    )
    .where(eq(supplements.userId, userId))
    .orderBy(supplements.sortOrder, supplements.createdAt);
  return rows;
}

/** date -> set of supplementIds taken, for a range. */
export async function getSupplementLogRange(
  userId: string,
  start: string,
  end: string,
): Promise<Map<string, Set<string>>> {
  const rows = await db
    .select({ date: supplementLog.date, supplementId: supplementLog.supplementId })
    .from(supplementLog)
    .where(
      and(
        eq(supplementLog.userId, userId),
        gte(supplementLog.date, start),
        lte(supplementLog.date, end),
      ),
    );
  const map = new Map<string, Set<string>>();
  for (const r of rows) {
    (map.get(r.date) ?? map.set(r.date, new Set()).get(r.date)!).add(r.supplementId);
  }
  return map;
}

/** The EXPLICIT day-type choice for a date, or null to fall through to the schedule. */
export async function getDayType(
  userId: string,
  date: string,
): Promise<"rest" | "training" | "heavy" | null> {
  const rows = await db
    .select({ dayType: trainingDays.dayType })
    .from(trainingDays)
    .where(and(eq(trainingDays.userId, userId), eq(trainingDays.date, date)));
  return rows[0]?.dayType ?? null;
}

/** Marked day types in a date range; absent dates are rest days. */
export async function getDayTypesInRange(
  userId: string,
  start: string,
  end: string,
): Promise<Map<string, "rest" | "training" | "heavy">> {
  const rows = await db
    .select({ date: trainingDays.date, dayType: trainingDays.dayType })
    .from(trainingDays)
    .where(
      and(
        eq(trainingDays.userId, userId),
        gte(trainingDays.date, start),
        lte(trainingDays.date, end),
      ),
    );
  return new Map(rows.map((r) => [r.date, r.dayType]));
}

export async function getDayTargets(
  userId: string,
): Promise<Partial<Record<"rest" | "training" | "heavy", DayTargetRow>>> {
  const rows = await db.select().from(dayTargets).where(eq(dayTargets.userId, userId));
  return Object.fromEntries(rows.map((r) => [r.dayType, r]));
}

/** Weight history, oldest first — ordered by the day it was logged FOR
 * (loggedDate), not insert time, so backdated entries sort correctly. */
export async function getWeightHistory(userId: string, limit = 30): Promise<WeightEntry[]> {
  const rows = await db
    .select()
    .from(weightEntries)
    .where(eq(weightEntries.userId, userId))
    .orderBy(desc(weightEntries.loggedDate))
    .limit(limit);
  return rows.reverse();
}

export async function getRangeEntries(
  userId: string,
  start: string,
  end: string,
): Promise<FoodEntry[]> {
  return db
    .select()
    .from(foodEntries)
    .where(
      and(
        eq(foodEntries.userId, userId),
        gte(foodEntries.loggedDate, start),
        lte(foodEntries.loggedDate, end),
      ),
    )
    .orderBy(foodEntries.loggedAt);
}

export interface DayAggregate extends DayTotals {
  date: string;
  entryCount: number;
}

export async function getRangeAggregates(
  userId: string,
  start: string,
  end: string,
): Promise<DayAggregate[]> {
  return db
    .select({
      date: foodEntries.loggedDate,
      calories: sql<number>`coalesce(sum(${foodEntries.calories}), 0)::float`,
      proteinG: sql<number>`coalesce(sum(${foodEntries.proteinG}), 0)::float`,
      carbsG: sql<number>`coalesce(sum(${foodEntries.carbsG}), 0)::float`,
      fatG: sql<number>`coalesce(sum(${foodEntries.fatG}), 0)::float`,
      fiberG: sql<number>`coalesce(sum(${foodEntries.fiberG}), 0)::float`,
      entryCount: sql<number>`count(*)::int`,
    })
    .from(foodEntries)
    .where(
      and(
        eq(foodEntries.userId, userId),
        gte(foodEntries.loggedDate, start),
        lte(foodEntries.loggedDate, end),
      ),
    )
    .groupBy(foodEntries.loggedDate)
    .orderBy(foodEntries.loggedDate);
}
