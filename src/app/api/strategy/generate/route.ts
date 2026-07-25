import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { wods, workoutStrategies } from "@/lib/db/schema";
import { getLatestReadyStrategy, getProfile, getUpcomingWod } from "@/lib/db/queries";
import { requireUserId } from "@/lib/actions/user";
import { todayIn } from "@/lib/dates";
import { buildAthleteContext, generateStrategy } from "@/lib/gemini-workouts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({ wodId: z.uuid().optional() });

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = await requireUserId();

  const json = await req.json().catch(() => ({}));
  const parsed = BodySchema.safeParse(json ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const profile = await getProfile(userId);
  if (!profile?.workoutsEnabled) {
    return NextResponse.json({ error: "Workout tracking is off" }, { status: 403 });
  }

  let wod = null;
  if (parsed.data.wodId) {
    const rows = await db
      .select()
      .from(wods)
      .where(
        and(
          eq(wods.id, parsed.data.wodId),
          eq(wods.status, "scheduled"),
          eq(wods.isWod, true),
        ),
      )
      .limit(1);
    wod = rows[0] ?? null;
  } else {
    wod = await getUpcomingWod(todayIn(profile.timezone), profile.timezone);
  }
  if (!wod) {
    return NextResponse.json({ error: "No workout to strategize" }, { status: 404 });
  }

  const athleteName = session.user.name?.split(" ")[0] ?? "the athlete";

  try {
    const context = await buildAthleteContext(userId, { excludeWodId: wod.id });
    const { content, model } = await generateStrategy(wod, context, athleteName);
    await db.insert(workoutStrategies).values({
      userId,
      wodId: wod.id,
      wodDate: wod.wodDate,
      content,
      model,
      status: "ready",
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("strategy/generate failed:", err);
    // Keep the failure visible for the retry UI — but never let a failed
    // REWRITE demote an existing working brief.
    const existing = await getLatestReadyStrategy(userId, wod.id).catch(() => null);
    if (!existing) {
      await db
        .insert(workoutStrategies)
        .values({
          userId,
          wodId: wod.id,
          wodDate: wod.wodDate,
          status: "error",
          error: err instanceof Error ? err.message : "Unknown error",
        })
        .catch(() => {});
    }
    return NextResponse.json(
      { error: "Couldn't generate the brief — try again" },
      { status: 502 },
    );
  }
}
