"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { benchmarkCategories, benchmarks, profiles, wodResultTypes, wodScores } from "@/lib/db/schema";
import { requireUserId } from "@/lib/actions/user";
import { parseBenchmarkValue, parseScore } from "@/lib/workout-score";

const WorkoutPrefsSchema = z.object({
  workoutsEnabled: z.boolean().optional(),
  weightUnit: z.enum(["kg", "lb"]).optional(),
  coachNotes: z.string().trim().max(600).optional(),
});

export async function setWorkoutPrefs(prefs: {
  workoutsEnabled?: boolean;
  weightUnit?: "kg" | "lb";
  coachNotes?: string;
}): Promise<void> {
  const userId = await requireUserId();
  const p = WorkoutPrefsSchema.parse(prefs);

  const set: Record<string, boolean | string | Date | null> = { updatedAt: new Date() };
  if (typeof p.workoutsEnabled === "boolean") set.workoutsEnabled = p.workoutsEnabled;
  if (p.weightUnit) set.weightUnit = p.weightUnit;
  if (p.coachNotes !== undefined) set.coachNotes = p.coachNotes || null;

  await db
    .insert(profiles)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: profiles.userId, set });

  revalidatePath("/workouts");
  revalidatePath("/settings");
}

const ScoreInputSchema = z.object({
  wodId: z.uuid().nullable().optional(),
  loggedDate: z.iso.date(),
  resultType: z.enum(wodResultTypes),
  score: z.string().trim().min(1).max(40),
  rx: z.boolean(),
  loads: z
    .array(
      z.object({
        movement: z.string().trim().min(1).max(60),
        weight: z.number().positive().max(1000),
        unit: z.enum(["kg", "lb"]),
      }),
    )
    .max(12)
    .optional(),
  rpe: z.number().int().min(1).max(10).nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type ScoreInput = z.infer<typeof ScoreInputSchema>;

export async function logScore(input: ScoreInput): Promise<void> {
  const userId = await requireUserId();
  const p = ScoreInputSchema.parse(input);
  const normalized = parseScore(p.resultType, p.score);

  await db.insert(wodScores).values({
    userId,
    wodId: p.wodId ?? null,
    loggedDate: p.loggedDate,
    resultType: p.resultType,
    score: p.score,
    ...normalized,
    rx: p.rx,
    loads: p.loads && p.loads.length > 0 ? p.loads : null,
    rpe: p.rpe ?? null,
    notes: p.notes || null,
  });

  revalidatePath("/workouts");
}

export async function updateScore(id: string, input: ScoreInput): Promise<void> {
  const userId = await requireUserId();
  const scoreId = z.uuid().parse(id);
  const p = ScoreInputSchema.parse(input);
  const normalized = parseScore(p.resultType, p.score);

  await db
    .update(wodScores)
    .set({
      resultType: p.resultType,
      score: p.score,
      ...normalized,
      rx: p.rx,
      loads: p.loads && p.loads.length > 0 ? p.loads : null,
      rpe: p.rpe ?? null,
      notes: p.notes || null,
      updatedAt: new Date(),
    })
    .where(and(eq(wodScores.id, scoreId), eq(wodScores.userId, userId)));

  revalidatePath("/workouts");
}

export async function deleteScore(id: string): Promise<void> {
  const userId = await requireUserId();
  const scoreId = z.uuid().parse(id);
  await db
    .delete(wodScores)
    .where(and(eq(wodScores.id, scoreId), eq(wodScores.userId, userId)));

  revalidatePath("/workouts");
}

const BenchmarkInputSchema = z.object({
  category: z.enum(benchmarkCategories),
  name: z.string().trim().min(1).max(60),
  valueText: z.string().trim().min(1).max(30),
  unit: z.string().trim().max(10).optional(),
  achievedOn: z.iso.date().nullable().optional(),
  notes: z.string().trim().max(300).optional(),
});

export type BenchmarkInput = z.infer<typeof BenchmarkInputSchema>;

const BenchmarkKeySchema = z.object({
  category: z.enum(benchmarkCategories),
  name: z.string().trim().min(1).max(60),
});

// previousKey: when an edit renames/recategorizes, the old row (part of the
// PK) is removed in the same server call — one round trip, no client window
// where the record exists in neither place.
export async function upsertBenchmark(
  input: BenchmarkInput,
  previousKey?: { category: (typeof benchmarkCategories)[number]; name: string },
): Promise<void> {
  const userId = await requireUserId();
  const p = BenchmarkInputSchema.parse(input);

  if (previousKey) {
    const prev = BenchmarkKeySchema.parse(previousKey);
    if (prev.category !== p.category || prev.name !== p.name) {
      await db
        .delete(benchmarks)
        .where(
          and(
            eq(benchmarks.userId, userId),
            eq(benchmarks.category, prev.category),
            eq(benchmarks.name, prev.name),
          ),
        );
    }
  }

  const row = {
    userId,
    category: p.category,
    name: p.name,
    valueText: p.valueText,
    valueNumeric: parseBenchmarkValue(p.valueText),
    unit: p.unit || null,
    achievedOn: p.achievedOn ?? null,
    notes: p.notes || null,
    updatedAt: new Date(),
  };

  await db
    .insert(benchmarks)
    .values(row)
    .onConflictDoUpdate({
      target: [benchmarks.userId, benchmarks.category, benchmarks.name],
      set: {
        valueText: row.valueText,
        valueNumeric: row.valueNumeric,
        unit: row.unit,
        achievedOn: row.achievedOn,
        notes: row.notes,
        updatedAt: row.updatedAt,
      },
    });

  revalidatePath("/workouts/benchmarks");
}

const PrevScoreSchema = z
  .object({
    resultType: z.enum(wodResultTypes),
    score: z.string().trim().min(1).max(40),
    rx: z.boolean(),
    loads: z
      .array(
        z.object({
          movement: z.string().trim().min(1).max(60),
          weight: z.number().positive().max(1000),
          unit: z.enum(["kg", "lb"]),
        }),
      )
      .max(12)
      .nullable(),
    rpe: z.number().int().min(1).max(10).nullable(),
    notes: z.string().trim().max(1000).nullable(),
    source: z.enum(["manual", "chat", "import"]),
  })
  .nullable();

/**
 * Undo for a chat auto-logged score: when the chat CREATED the row, delete
 * it; when it UPDATED an existing entry (e.g. a manual one), restore the
 * previous values instead of destroying the user's data.
 */
export async function undoChatScore(
  id: string,
  prev: z.infer<typeof PrevScoreSchema>,
): Promise<void> {
  const userId = await requireUserId();
  const scoreId = z.uuid().parse(id);
  const p = PrevScoreSchema.parse(prev);

  if (!p) {
    await db
      .delete(wodScores)
      .where(and(eq(wodScores.id, scoreId), eq(wodScores.userId, userId)));
  } else {
    const normalized = parseScore(p.resultType, p.score);
    await db
      .update(wodScores)
      .set({
        resultType: p.resultType,
        score: p.score,
        ...normalized,
        rx: p.rx,
        loads: p.loads,
        rpe: p.rpe,
        notes: p.notes,
        source: p.source,
        updatedAt: new Date(),
      })
      .where(and(eq(wodScores.id, scoreId), eq(wodScores.userId, userId)));
  }
  revalidatePath("/workouts");
}

const PrevBenchmarkSchema = z
  .object({
    valueText: z.string().trim().min(1).max(30),
    unit: z.string().trim().max(10).nullable(),
    achievedOn: z.iso.date().nullable(),
    notes: z.string().trim().max(300).nullable(),
  })
  .nullable();

/**
 * Undo for a chat-driven PR update: restore the previous benchmark row, or
 * delete it when the chat created it fresh.
 */
export async function undoBenchmarkUpdate(
  category: (typeof benchmarkCategories)[number],
  name: string,
  prev: {
    valueText: string;
    unit: string | null;
    achievedOn: string | null;
    notes: string | null;
  } | null,
): Promise<void> {
  const userId = await requireUserId();
  const cat = z.enum(benchmarkCategories).parse(category);
  const n = z.string().trim().min(1).max(60).parse(name);
  const p = PrevBenchmarkSchema.parse(prev);

  if (!p) {
    await db
      .delete(benchmarks)
      .where(
        and(eq(benchmarks.userId, userId), eq(benchmarks.category, cat), eq(benchmarks.name, n)),
      );
  } else {
    const set = {
      valueText: p.valueText,
      valueNumeric: parseBenchmarkValue(p.valueText),
      unit: p.unit,
      achievedOn: p.achievedOn,
      notes: p.notes,
      updatedAt: new Date(),
    };
    await db
      .insert(benchmarks)
      .values({ userId, category: cat, name: n, ...set })
      .onConflictDoUpdate({
        target: [benchmarks.userId, benchmarks.category, benchmarks.name],
        set,
      });
  }
  revalidatePath("/workouts/benchmarks");
}

export async function deleteBenchmark(
  category: (typeof benchmarkCategories)[number],
  name: string,
): Promise<void> {
  const userId = await requireUserId();
  const cat = z.enum(benchmarkCategories).parse(category);
  const n = z.string().trim().min(1).max(60).parse(name);
  await db
    .delete(benchmarks)
    .where(
      and(
        eq(benchmarks.userId, userId),
        eq(benchmarks.category, cat),
        eq(benchmarks.name, n),
      ),
    );

  revalidatePath("/workouts/benchmarks");
}
