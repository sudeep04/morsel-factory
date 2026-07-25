import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { benchmarks, strategyChats, wodScores, wods, type Benchmark } from "@/lib/db/schema";
import { getLatestReadyStrategy, getProfile, getStrategyChat } from "@/lib/db/queries";
import { requireUserId } from "@/lib/actions/user";
import { buildAthleteContext, strategyChatTurn } from "@/lib/gemini-workouts";
import { parseBenchmarkValue, parseScore } from "@/lib/workout-score";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BodySchema = z.object({
  wodId: z.uuid(),
  message: z.string().trim().min(1).max(1000),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = await requireUserId();

  const json = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const { wodId, message } = parsed.data;

  const profile = await getProfile(userId);
  if (!profile?.workoutsEnabled) {
    return NextResponse.json({ error: "Workout tracking is off" }, { status: 403 });
  }

  const wodRows = await db.select().from(wods).where(eq(wods.id, wodId)).limit(1);
  const wod = wodRows[0];
  if (!wod) {
    return NextResponse.json({ error: "Workout not found" }, { status: 404 });
  }

  const strategy = await getLatestReadyStrategy(userId, wodId);
  if (!strategy?.content) {
    return NextResponse.json(
      { error: "Generate a brief first, then ask away" },
      { status: 409 },
    );
  }

  const athleteName = session.user.name?.split(" ")[0] ?? "the athlete";

  try {
    const [context, thread] = await Promise.all([
      buildAthleteContext(userId, { excludeWodId: wodId }),
      getStrategyChat(userId, wodId, 20),
    ]);
    const turn = await strategyChatTurn(
      wod,
      strategy.content,
      context,
      athleteName,
      thread,
      message,
    );

    // Persist the exchange only after Gemini succeeds — a failed call
    // shouldn't leave a hanging user turn in the thread.
    await db.insert(strategyChats).values({ userId, wodId, role: "user", content: message });
    await db.insert(strategyChats).values({ userId, wodId, role: "model", content: turn.reply });

    // Auto-log a reported result: one score per user per WOD — a second
    // report UPDATES (most recent row wins as the target). When updating,
    // the previous values travel back so the chip's Undo restores rather
    // than deletes a pre-existing entry.
    type PrevScore = {
      resultType: string;
      score: string;
      rx: boolean;
      loads: unknown;
      rpe: number | null;
      notes: string | null;
      source: string;
    };
    let logged: {
      id: string;
      score: string;
      resultType: string;
      rx: boolean;
      prev: PrevScore | null;
    } | null = null;
    if (turn.logged) {
      const normalized = parseScore(turn.logged.resultType, turn.logged.score);
      const values = {
        resultType: turn.logged.resultType,
        score: turn.logged.score,
        ...normalized,
        rx: turn.logged.rx,
        loads:
          turn.logged.loads && turn.logged.loads.length > 0 ? turn.logged.loads : null,
        rpe: turn.logged.rpe ?? null,
        notes: turn.logged.notes || null,
        source: "chat" as const,
        updatedAt: new Date(),
      };
      const existing = await db
        .select()
        .from(wodScores)
        .where(and(eq(wodScores.userId, userId), eq(wodScores.wodId, wodId)))
        .orderBy(desc(wodScores.createdAt))
        .limit(1);
      let scoreId: string;
      let prev: PrevScore | null = null;
      if (existing[0]) {
        scoreId = existing[0].id;
        prev = {
          resultType: existing[0].resultType,
          score: existing[0].score,
          rx: existing[0].rx,
          loads: existing[0].loads,
          rpe: existing[0].rpe,
          notes: existing[0].notes,
          source: existing[0].source,
        };
        await db.update(wodScores).set(values).where(eq(wodScores.id, scoreId));
      } else {
        const inserted = await db
          .insert(wodScores)
          .values({ userId, wodId, loggedDate: wod.wodDate, ...values })
          .returning({ id: wodScores.id });
        scoreId = inserted[0].id;
      }
      logged = {
        id: scoreId,
        score: turn.logged.score,
        resultType: turn.logged.resultType,
        rx: turn.logged.rx,
        prev,
      };
    }

    // PR upserts — capture the previous row so the chip's Undo can restore
    // it. Deduped by key (a duplicate would capture the intermediate write),
    // and guarded semantically: the model's "never invent" is a promise, so
    // a claimed PR that doesn't actually beat the stored value is skipped.
    const prs: {
      category: Benchmark["category"];
      name: string;
      valueText: string;
      unit: string | null;
      prev: { valueText: string; unit: string | null; achievedOn: string | null; notes: string | null } | null;
    }[] = [];
    const seenPrKeys = new Set<string>();
    for (const b of turn.benchmarkUpdates) {
      const key = `${b.category}:${b.name}`;
      if (seenPrKeys.has(key)) continue;
      seenPrKeys.add(key);
      // Normalize: the model sometimes writes the unit inside the value AND
      // in the unit field ("3RM 60 kg" + "kg") — strip the trailing token.
      if (b.unit) {
        const trailingUnit = new RegExp(
          `\\s*${b.unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`,
          "i",
        );
        b.valueText = b.valueText.replace(trailingUnit, "").trim() || b.valueText;
      }
      const prevRows = await db
        .select()
        .from(benchmarks)
        .where(
          and(
            eq(benchmarks.userId, userId),
            eq(benchmarks.category, b.category),
            eq(benchmarks.name, b.name),
          ),
        )
        .limit(1);
      const prev = prevRows[0]
        ? {
            valueText: prevRows[0].valueText,
            unit: prevRows[0].unit,
            achievedOn: prevRows[0].achievedOn,
            notes: prevRows[0].notes,
          }
        : null;
      // Semantic guard: an update to an EXISTING benchmark must beat it.
      // Time-shaped values (mm:ss) are lower-is-better; loads/reps higher.
      if (prevRows[0]) {
        const newNum = parseBenchmarkValue(b.valueText);
        const prevNum =
          prevRows[0].valueNumeric ?? parseBenchmarkValue(prevRows[0].valueText);
        if (newNum == null || prevNum == null) continue;
        const timey = /\d:\d/.test(b.valueText);
        const beats = timey ? newNum < prevNum : newNum > prevNum;
        if (!beats) continue;
      }
      const row = {
        userId,
        category: b.category,
        name: b.name,
        valueText: b.valueText,
        valueNumeric: parseBenchmarkValue(b.valueText),
        unit: b.unit || null,
        achievedOn: wod.wodDate,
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
            updatedAt: row.updatedAt,
          },
        });
      prs.push({ category: b.category, name: b.name, valueText: b.valueText, unit: b.unit ?? null, prev });
    }

    return NextResponse.json({ reply: turn.reply, logged, prs });
  } catch (err) {
    console.error("strategy/chat failed:", err);
    return NextResponse.json(
      { error: "The coach is unreachable — try again" },
      { status: 502 },
    );
  }
}
