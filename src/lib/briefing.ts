import { db } from "@/lib/db";
import { workoutStrategies, type Wod } from "@/lib/db/schema";
import { getLatestReadyStrategy, getWorkoutUsers } from "@/lib/db/queries";
import { addDays, todayIn } from "@/lib/dates";
import { buildAthleteContext, generateStrategy } from "@/lib/gemini-workouts";
import { sendPushToUser } from "@/lib/push";

export interface BriefRunResult {
  briefed: number;
  already: number;
  outsideWindow: number;
  errors: number;
}

/**
 * Write the personal brief for one WOD for every workout-enabled athlete
 * whose today/tomorrow window contains it, then push each of them.
 * Runs from the ingest webhook (the moment the coach posts) and from the
 * nightly cron (safety net — idempotent via the ready-brief check).
 * force=true regenerates even when a brief exists: the coach edited the
 * workout body, so existing briefs are stale.
 */
export async function briefAllAthletesForWod(
  wod: Wod,
  opts?: { force?: boolean },
): Promise<BriefRunResult> {
  const result: BriefRunResult = { briefed: 0, already: 0, outsideWindow: 0, errors: 0 };
  const athletes = await getWorkoutUsers();

  for (const athlete of athletes) {
    try {
      const today = todayIn(athlete.timezone);
      if (wod.wodDate < today || wod.wodDate > addDays(today, 1)) {
        result.outsideWindow++;
        continue;
      }
      if (!opts?.force) {
        const existing = await getLatestReadyStrategy(athlete.userId, wod.id);
        if (existing) {
          result.already++;
          continue;
        }
      }
      const context = await buildAthleteContext(athlete.userId, { excludeWodId: wod.id });
      const firstName = athlete.name?.split(" ")[0] ?? "the athlete";
      const { content, model } = await generateStrategy(wod, context, firstName);
      await db.insert(workoutStrategies).values({
        userId: athlete.userId,
        wodId: wod.id,
        wodDate: wod.wodDate,
        content,
        model,
        status: "ready",
      });
      await sendPushToUser(athlete.userId, {
        title: opts?.force ? "The WOD changed — brief updated" : "Your brief is ready",
        body: "Pacing, loads, and one thing to watch — from your coach.",
        url: "/workouts",
        tag: "brief",
      });
      result.briefed++;
    } catch (err) {
      // One athlete's failure must not stop the rest.
      console.error(`briefing failed for ${athlete.userId.slice(0, 6)}:`, err);
      result.errors++;
    }
  }
  return result;
}
