"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  dayTargets,
  profiles,
  supplementLog,
  supplements,
  trainingDays,
  waterLog,
  weightEntries,
} from "@/lib/db/schema";
import { getProfile } from "@/lib/db/queries";
import { todayIn } from "@/lib/dates";
import { requireUserId } from "@/lib/actions/user";
import {
  DayTargetsInputSchema,
  WEIGHT_MAX_KG,
  WEIGHT_MIN_KG,
  type DayTargetsInput,
} from "@/lib/schemas";

// 250ml glasses; 40 glasses = 10L manual-entry ceiling
export async function setWaterGlasses(count: number): Promise<void> {
  const userId = await requireUserId();
  const glasses = z.number().int().min(0).max(40).parse(count);
  const profile = await getProfile(userId);
  const date = todayIn(profile?.timezone ?? "Asia/Kolkata");

  await db
    .insert(waterLog)
    .values({ userId, date, glasses })
    .onConflictDoUpdate({
      target: [waterLog.userId, waterLog.date],
      set: { glasses },
    });
  revalidatePath("/");
}

export async function logWeight(weightKg: number, date?: string): Promise<void> {
  const userId = await requireUserId();
  const w = z.number().min(WEIGHT_MIN_KG).max(WEIGHT_MAX_KG).parse(weightKg);
  const profile = await getProfile(userId);
  const tz = profile?.timezone ?? "Asia/Kolkata";
  const today = todayIn(tz);
  const loggedDate = date
    ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(date)
    : today;
  if (loggedDate > today) throw new Error("Can't log weight for a future date");

  // One weight per day: replace that day's entry if it exists
  await db
    .delete(weightEntries)
    .where(and(eq(weightEntries.userId, userId), eq(weightEntries.loggedDate, loggedDate)));
  await db.insert(weightEntries).values({ userId, weightKg: w, loggedDate });

  // The profile (TDEE input) follows the MOST RECENT weight entry
  const latest = await db
    .select({ weightKg: weightEntries.weightKg })
    .from(weightEntries)
    .where(eq(weightEntries.userId, userId))
    .orderBy(desc(weightEntries.loggedDate))
    .limit(1);
  const latestKg = latest[0]?.weightKg ?? w;
  await db
    .insert(profiles)
    .values({ userId, weightKg: latestKg, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { weightKg: latestKg, updatedAt: new Date() },
    });

  revalidatePath("/");
  revalidatePath("/analytics");
  revalidatePath("/settings");
}

// No revalidatePath here on purpose: the caller does reliableRefresh() after
// awaiting. Sending a revalidated flight payload IN the action response AND
// refreshing makes two concurrent RSC applications race, which WebKit
// intermittently fails to commit (chip updates, hero doesn't).
export async function setDayType(type: "rest" | "training" | "heavy"): Promise<void> {
  const userId = await requireUserId();
  const t = z.enum(["rest", "training", "heavy"]).parse(type);
  const profile = await getProfile(userId);
  const date = todayIn(profile?.timezone ?? "Asia/Kolkata");
  // Always store the explicit choice — "rest" must be able to override a
  // weekly schedule that says training/heavy.
  await db
    .insert(trainingDays)
    .values({ userId, date, dayType: t })
    .onConflictDoUpdate({
      target: [trainingDays.userId, trainingDays.date],
      set: { dayType: t },
    });
}

export async function saveDayTargets(input: DayTargetsInput): Promise<void> {
  const userId = await requireUserId();
  const parsed = DayTargetsInputSchema.parse(input);
  for (const dayType of ["rest", "training", "heavy"] as const) {
    const set = parsed[dayType];
    await db
      .insert(dayTargets)
      .values({ userId, dayType, ...set })
      .onConflictDoUpdate({
        target: [dayTargets.userId, dayTargets.dayType],
        set,
      });
  }
  revalidatePath("/settings");
}

export async function addSupplement(name: string): Promise<void> {
  const userId = await requireUserId();
  const clean = z.string().trim().min(1).max(60).parse(name);
  await db.insert(supplements).values({ userId, name: clean });
  revalidatePath("/");
  revalidatePath("/settings");
}

export async function reorderSupplements(orderedIds: string[]): Promise<void> {
  const userId = await requireUserId();
  const ids = z.array(z.string().uuid()).min(1).max(50).parse(orderedIds);
  for (let i = 0; i < ids.length; i++) {
    await db
      .update(supplements)
      .set({ sortOrder: i })
      .where(and(eq(supplements.id, ids[i]), eq(supplements.userId, userId)));
  }
  revalidatePath("/");
  revalidatePath("/settings");
}

export async function removeSupplement(id: string): Promise<void> {
  const userId = await requireUserId();
  await db
    .delete(supplements)
    .where(and(eq(supplements.id, z.string().uuid().parse(id)), eq(supplements.userId, userId)));
  revalidatePath("/");
  revalidatePath("/settings");
}

export async function setSupplementTaken(
  id: string,
  taken: boolean,
  onDate?: string,
): Promise<void> {
  const userId = await requireUserId();
  const suppId = z.string().uuid().parse(id);
  const profile = await getProfile(userId);
  const today = todayIn(profile?.timezone ?? "Asia/Kolkata");
  const requested = onDate ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(onDate) : today;
  if (requested > today) throw new Error("Can't log supplements for the future");
  const date = requested;
  if (taken) {
    await db
      .insert(supplementLog)
      .values({ userId, supplementId: suppId, date })
      .onConflictDoNothing();
  } else {
    await db
      .delete(supplementLog)
      .where(
        and(
          eq(supplementLog.userId, userId),
          eq(supplementLog.supplementId, suppId),
          eq(supplementLog.date, date),
        ),
      );
  }
  revalidatePath("/");
}
