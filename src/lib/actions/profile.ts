"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { ProfileInputSchema, type ProfileInput } from "@/lib/schemas";

export async function upsertProfile(input: ProfileInput): Promise<void> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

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
