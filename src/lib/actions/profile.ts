"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { requireUserId } from "@/lib/actions/user";
import { ProfileInputSchema, type ProfileInput } from "@/lib/schemas";

export async function setWidgetPrefs(prefs: {
  showWater?: boolean;
  showWeight?: boolean;
}): Promise<void> {
  const userId = await requireUserId();

  const set: Record<string, boolean | Date> = { updatedAt: new Date() };
  if (typeof prefs.showWater === "boolean") set.showWater = prefs.showWater;
  if (typeof prefs.showWeight === "boolean") set.showWeight = prefs.showWeight;

  await db
    .insert(profiles)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: profiles.userId, set });

  revalidatePath("/");
  revalidatePath("/settings");
}

export async function setTrainingPrefs(prefs: {
  trainingMode?: boolean;
  heavyDayEnabled?: boolean;
}): Promise<void> {
  const userId = await requireUserId();
  const set: Record<string, boolean | Date> = { updatedAt: new Date() };
  if (typeof prefs.trainingMode === "boolean") set.trainingMode = prefs.trainingMode;
  if (typeof prefs.heavyDayEnabled === "boolean") set.heavyDayEnabled = prefs.heavyDayEnabled;

  await db
    .insert(profiles)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: profiles.userId, set });
}

const WeeklyScheduleSchema = z
  .array(z.enum(["rest", "training", "heavy"]))
  .length(7)
  .nullable();

export async function saveWeeklySchedule(
  schedule: ("rest" | "training" | "heavy")[] | null,
): Promise<void> {
  const userId = await requireUserId();
  const parsed = WeeklyScheduleSchema.parse(schedule);
  const set = { weeklySchedule: parsed ? parsed.join(",") : null, updatedAt: new Date() };
  await db
    .insert(profiles)
    .values({ userId, ...set })
    .onConflictDoUpdate({ target: profiles.userId, set });
}

export async function upsertProfile(input: ProfileInput): Promise<void> {
  const userId = await requireUserId();
  const p = ProfileInputSchema.parse(input);
  await db
    .insert(profiles)
    .values({ userId, ...p, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { ...p, updatedAt: new Date() },
    });

  revalidatePath("/", "layout");
}
