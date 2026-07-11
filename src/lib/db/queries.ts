import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { foodEntries, profiles, type FoodEntry, type Profile } from "@/lib/db/schema";

export async function getProfile(userId: string): Promise<Profile | null> {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId));
  return rows[0] ?? null;
}

export interface DayTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export async function getDayTotals(userId: string, date: string): Promise<DayTotals> {
  const rows = await db
    .select({
      calories: sql<number>`coalesce(sum(${foodEntries.calories}), 0)::float`,
      proteinG: sql<number>`coalesce(sum(${foodEntries.proteinG}), 0)::float`,
      carbsG: sql<number>`coalesce(sum(${foodEntries.carbsG}), 0)::float`,
      fatG: sql<number>`coalesce(sum(${foodEntries.fatG}), 0)::float`,
    })
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), eq(foodEntries.loggedDate, date)));
  return rows[0] ?? { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 };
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
      timesLogged: sql<number>`count(*)::int`,
      lastLogged: sql<string>`max(${foodEntries.loggedAt})::text`,
    })
    .from(foodEntries)
    .where(
      and(
        eq(foodEntries.userId, userId),
        gte(foodEntries.loggedAt, sql`now() - interval '30 days'`),
      ),
    )
    .groupBy(
      foodEntries.name,
      foodEntries.quantity,
      foodEntries.calories,
      foodEntries.proteinG,
      foodEntries.carbsG,
      foodEntries.fatG,
    )
    .orderBy(sql`count(*) desc`, sql`max(${foodEntries.loggedAt}) desc`)
    .limit(limit);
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
