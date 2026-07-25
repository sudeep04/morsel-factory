import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { benchmarks, wodScores } from "@/lib/db/schema";
import { requireUserId } from "@/lib/actions/user";
import { getProfile } from "@/lib/db/queries";
import { parseWorkoutImport } from "@/lib/gemini-workouts";
import { parseBenchmarkValue, parseScore } from "@/lib/workout-score";
import { ImportBenchmarkSchema, ImportResultSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";
// Live-measured: a full history parse can take ~90s of Gemini time.
export const maxDuration = 300;

const ParseBody = z.object({
  mode: z.literal("parse"),
  text: z.string().trim().min(20).max(60000),
});

const SaveBody = z.object({
  mode: z.literal("save"),
  benchmarks: z.array(ImportBenchmarkSchema).max(200),
  results: z.array(ImportResultSchema).max(1000),
});

const BodySchema = z.discriminatedUnion("mode", [ParseBody, SaveBody]);

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = await requireUserId();

  const profile = await getProfile(userId);
  if (!profile?.workoutsEnabled) {
    return NextResponse.json({ error: "Workout tracking is off" }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const input = parsed.data;

  if (input.mode === "parse") {
    try {
      const preview = await parseWorkoutImport(input.text);
      if (preview.benchmarks.length === 0 && preview.results.length === 0) {
        return NextResponse.json(
          {
            error:
              preview.dropped > 0
                ? `Found ${preview.dropped} entries but couldn't read them — try reformatting`
                : "Couldn't find any workout data in that text",
          },
          { status: 422 },
        );
      }
      return NextResponse.json(preview);
    } catch (err) {
      console.error("workout-import parse failed:", err);
      return NextResponse.json(
        { error: "Couldn't parse the export — try a smaller chunk" },
        { status: 502 },
      );
    }
  }

  // save — nothing was written during parse; this commits the user-confirmed
  // preview. Loops of upserts/inserts (Neon HTTP: no transactions). Progress
  // counters make a mid-batch failure resumable instead of re-inserting.
  let savedBenchmarks = 0;
  let savedResults = 0;
  try {
    for (const b of input.benchmarks) {
      const row = {
        userId,
        category: b.category,
        name: b.name,
        valueText: b.valueText,
        valueNumeric: parseBenchmarkValue(b.valueText),
        unit: b.unit || null,
        achievedOn: b.achievedOn ?? null,
        notes: b.notes || null,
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
      savedBenchmarks++;
    }
    for (const s of input.results) {
      const normalized = parseScore(s.resultType, s.score);
      // Imported workouts predate our wods table — keep the description in
      // the notes so the context isn't lost.
      const notes = [s.workout && `WOD: ${s.workout}`, s.notes]
        .filter(Boolean)
        .join("\n");
      await db.insert(wodScores).values({
        userId,
        wodId: null,
        source: "import",
        loggedDate: s.loggedDate,
        resultType: s.resultType,
        score: s.score,
        ...normalized,
        rx: s.rx,
        loads: s.loads && s.loads.length > 0 ? s.loads : null,
        rpe: s.rpe ?? null,
        notes: notes || null,
      });
      savedResults++;
    }
    return NextResponse.json({
      ok: true,
      saved: { benchmarks: savedBenchmarks, results: savedResults },
    });
  } catch (err) {
    console.error("workout-import save failed:", err);
    // committed counts let the client slice the payload and resume — a
    // blind retry would re-insert already-saved results (no dedup key).
    return NextResponse.json(
      {
        error: "Saving stopped part-way — tap import again to continue",
        committed: { benchmarks: savedBenchmarks, results: savedResults },
      },
      { status: 500 },
    );
  }
}
