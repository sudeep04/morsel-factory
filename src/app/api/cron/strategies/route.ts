import { NextResponse } from "next/server";
import { getBriefableWods, getWorkoutUsers } from "@/lib/db/queries";
import { todayIn } from "@/lib/dates";
import { briefAllAthletesForWod } from "@/lib/briefing";

// Nightly safety net (~21:00 IST): the ingest webhook already briefs the
// moment the coach posts; this catches anything it missed (webhook down,
// Gemini hiccup, queued WODs entering the window) — idempotent throughout.
// Machine auth only — Vercel sends Authorization: Bearer ${CRON_SECRET}.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("cron/strategies: CRON_SECRET is not configured");
    return NextResponse.json({ error: "Cron not configured" }, { status: 503 });
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let due;
  try {
    // The gym runs on IST; per-athlete timezone windows are re-checked
    // inside briefAllAthletesForWod, so this is only the candidate set.
    const athletes = await getWorkoutUsers();
    if (athletes.length === 0) {
      return NextResponse.json({ ok: true, summary: {}, skipped: "no-athletes" });
    }
    due = await getBriefableWods(todayIn("Asia/Kolkata"));
  } catch (err) {
    console.error("cron/strategies: candidate lookup failed:", err);
    return NextResponse.json({ ok: false, error: "candidate-lookup-failed" });
  }
  if (due.length === 0) {
    return NextResponse.json({ ok: true, summary: {}, skipped: "no-wod" });
  }

  const summary: Record<string, string> = {};
  for (const wod of due) {
    const r = await briefAllAthletesForWod(wod);
    summary[wod.wodDate] =
      `briefed:${r.briefed} already:${r.already} window:${r.outsideWindow} errors:${r.errors}`;
  }

  // Always 200 — Vercel cron shouldn't retry-storm; failures are visible in
  // the summary + logs and the manual button is the recovery path.
  return NextResponse.json({ ok: true, summary });
}
