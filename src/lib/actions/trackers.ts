"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { profiles, waterLog, weightEntries } from "@/lib/db/schema";
import { getProfile } from "@/lib/db/queries";
import { todayIn } from "@/lib/dates";

async function requireUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new Error("Not authenticated");
  return id;
}

export async function setWaterGlasses(count: number): Promise<void> {
  const userId = await requireUserId();
  const glasses = z.number().int().min(0).max(16).parse(count);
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

export async function logWeight(weightKg: number): Promise<void> {
  const userId = await requireUserId();
  const w = z.number().min(20).max(400).parse(weightKg);
  const profile = await getProfile(userId);
  const tz = profile?.timezone ?? "Asia/Kolkata";
  const loggedDate = todayIn(tz);

  // One weight per day: replace today's entry if it exists
  await db
    .delete(weightEntries)
    .where(and(eq(weightEntries.userId, userId), eq(weightEntries.loggedDate, loggedDate)));
  await db.insert(weightEntries).values({ userId, weightKg: w, loggedDate });

  // Latest weight feeds the TDEE suggestion
  await db
    .insert(profiles)
    .values({ userId, weightKg: w, updatedAt: new Date() })
    .onConflictDoUpdate({ target: profiles.userId, set: { weightKg: w, updatedAt: new Date() } });

  revalidatePath("/");
  revalidatePath("/analytics");
  revalidatePath("/settings");
}
