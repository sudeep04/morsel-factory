"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { foodEntries, type EntrySource, type MealSlot } from "@/lib/db/schema";
import { getProfile } from "@/lib/db/queries";
import { todayIn } from "@/lib/dates";
import { inferMealSlot, isMealSlot } from "@/lib/slots";
import { SaveItemSchema, type SaveItem } from "@/lib/schemas";

async function requireUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new Error("Not authenticated");
  return id;
}

async function userTimezone(userId: string): Promise<string> {
  const profile = await getProfile(userId);
  return profile?.timezone ?? "Asia/Kolkata";
}

export async function createEntries(
  items: SaveItem[],
  source: EntrySource,
  mealSlot?: MealSlot,
): Promise<{ ids: string[] }> {
  const userId = await requireUserId();
  const parsed = z.array(SaveItemSchema).min(1).max(20).parse(items);
  const tz = await userTimezone(userId);
  const loggedDate = todayIn(tz);
  const slot: MealSlot = isMealSlot(mealSlot) ? mealSlot : inferMealSlot(new Date(), tz);

  const inserted = await db
    .insert(foodEntries)
    .values(
      parsed.map((item) => ({
        userId,
        name: item.name,
        quantity: item.quantity,
        calories: item.calories,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        source,
        mealSlot: slot,
        loggedDate,
      })),
    )
    .returning({ id: foodEntries.id });

  revalidatePath("/");
  revalidatePath("/add");
  revalidatePath("/analytics");
  return { ids: inserted.map((r) => r.id) };
}

/** One-tap re-log of a previous meal, optionally scaled (0.5x, 1.5x, ...). */
export async function relogEntry(
  item: SaveItem,
  multiplier = 1,
  mealSlot?: MealSlot,
): Promise<{ ids: string[] }> {
  const m = z.number().min(0.25).max(5).parse(multiplier);
  const scaled: SaveItem = {
    ...item,
    quantity: m === 1 ? item.quantity : `${item.quantity} ×${m}`,
    calories: Math.round(item.calories * m),
    proteinG: Math.round(item.proteinG * m * 10) / 10,
    carbsG: Math.round(item.carbsG * m * 10) / 10,
    fatG: Math.round(item.fatG * m * 10) / 10,
  };
  return createEntries([scaled], "repeat", mealSlot);
}

export async function updateEntry(id: string, fields: SaveItem): Promise<void> {
  const userId = await requireUserId();
  const parsed = SaveItemSchema.parse(fields);
  await db
    .update(foodEntries)
    .set({
      name: parsed.name,
      quantity: parsed.quantity,
      calories: parsed.calories,
      proteinG: parsed.proteinG,
      carbsG: parsed.carbsG,
      fatG: parsed.fatG,
    })
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, userId)));
  revalidatePath("/");
  revalidatePath("/analytics");
}

export async function deleteEntry(id: string): Promise<void> {
  const userId = await requireUserId();
  await db
    .delete(foodEntries)
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, userId)));
  revalidatePath("/");
  revalidatePath("/add");
  revalidatePath("/analytics");
}

/** Undo helper for the re-log toast. */
export async function deleteEntries(ids: string[]): Promise<void> {
  const userId = await requireUserId();
  for (const id of z.array(z.string().uuid()).max(20).parse(ids)) {
    await db
      .delete(foodEntries)
      .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, userId)));
  }
  revalidatePath("/");
  revalidatePath("/add");
  revalidatePath("/analytics");
}
