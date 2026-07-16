"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { foodEntries, hiddenUsuals, type EntrySource, type MealSlot } from "@/lib/db/schema";
import { getProfile } from "@/lib/db/queries";
import { todayIn } from "@/lib/dates";
import { inferMealSlot, isMealSlot } from "@/lib/slots";
import { requireUserId } from "@/lib/actions/user";
import { SaveItemSchema, type SaveItem } from "@/lib/schemas";

async function userTimezone(userId: string): Promise<string> {
  const profile = await getProfile(userId);
  return profile?.timezone ?? "Asia/Kolkata";
}

export async function createEntries(
  items: SaveItem[],
  source: EntrySource,
  mealSlot?: MealSlot,
  date?: string,
): Promise<{ ids: string[] }> {
  const userId = await requireUserId();
  const parsed = z.array(SaveItemSchema).min(1).max(20).parse(items);
  const tz = await userTimezone(userId);
  const today = todayIn(tz);
  // Backdated logging: any past date up to a year back; future clamps to today
  const requested = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today;
  const loggedDate = requested > today ? today : requested;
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
        fiberG: item.fiberG,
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
  date?: string,
): Promise<{ ids: string[] }> {
  const m = z.number().min(0.25).max(5).parse(multiplier);
  const scaled: SaveItem = {
    ...item,
    quantity: m === 1 ? item.quantity : `${item.quantity} ×${m}`,
    calories: Math.round(item.calories * m),
    proteinG: Math.round(item.proteinG * m * 10) / 10,
    carbsG: Math.round(item.carbsG * m * 10) / 10,
    fatG: Math.round(item.fatG * m * 10) / 10,
    fiberG: Math.round(item.fiberG * m * 10) / 10,
  };
  return createEntries([scaled], "repeat", mealSlot, date);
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
      fiberG: parsed.fiberG,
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

/** Remove a (name, quantity) combo from the derived Usuals list. History stays intact. */
export async function hideUsual(name: string, quantity: string): Promise<void> {
  const userId = await requireUserId();
  await db
    .insert(hiddenUsuals)
    .values({
      userId,
      name: z.string().min(1).max(120).parse(name),
      quantity: z.string().min(1).max(60).parse(quantity),
    })
    .onConflictDoNothing();
  revalidatePath("/add");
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
