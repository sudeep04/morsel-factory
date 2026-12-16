import { NextResponse } from "next/server";
import { and, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { benchmarks, foodEntries, waterLog, weightEntries, wodScores, wods } from "@/lib/db/schema";

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// First meaningful line of a WOD body, markdown markers stripped — enough
// context for a row without dumping the whole workout into a cell.
function wodSnippet(body: string | null): string {
  if (!body) return "";
  const line = body
    .split("\n")
    .map((l) => l.replace(/[*_~]/g, "").trim())
    .filter((l) => l.length > 0 && !/^\d{1,2}-[A-Za-z]+-\d{4}\|/.test(l))[0];
  return line ?? "";
}

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = new URL(req.url).searchParams;
  const type = params.get("type") ?? "food";
  const from = params.get("from") || null;
  const to = params.get("to") || null;
  // Shape AND semantics: "2026-02-31" passes the regex but rolls over, and
  // "2026-13-01" parses to an Invalid Date (toISOString would THROW).
  const validDate = (s: string) => {
    if (!DATE_RE.test(s)) return false;
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  };
  if ((from && !validDate(from)) || (to && !validDate(to))) {
    return NextResponse.json({ error: "Dates must be valid yyyy-mm-dd" }, { status: 400 });
  }
  // A reversed range matches nothing and would download a header-only CSV
  // that looks like lost data — reject it instead. yyyy-mm-dd compares
  // correctly as a string.
  if (from && to && from > to) {
    return NextResponse.json(
      { error: "The From date is after the To date" },
      { status: 400 },
    );
  }

  // Build the per-type date filter alongside the user scope.
  const range = (col: Parameters<typeof gte>[0]): SQL[] => [
    ...(from ? [gte(col, from)] : []),
    ...(to ? [lte(col, to)] : []),
  ];

  let csv: string;

  if (type === "weight") {
    const rows = await db
      .select()
      .from(weightEntries)
      .where(and(eq(weightEntries.userId, userId), ...range(weightEntries.loggedDate)))
      .orderBy(desc(weightEntries.loggedDate));
    csv = toCsv([
      ["date", "weight_kg"],
      ...rows.map((r) => [r.loggedDate, r.weightKg]),
    ]);
  } else if (type === "water") {
    const rows = await db
      .select()
      .from(waterLog)
      .where(and(eq(waterLog.userId, userId), ...range(waterLog.date)))
      .orderBy(desc(waterLog.date));
    csv = toCsv([
      ["date", "glasses", "ml"],
      ...rows.map((r) => [r.date, r.glasses, r.glasses * 250]),
    ]);
  } else if (type === "food") {
    const rows = await db
      .select()
      .from(foodEntries)
      .where(and(eq(foodEntries.userId, userId), ...range(foodEntries.loggedDate)))
      .orderBy(desc(foodEntries.loggedAt));
    csv = toCsv([
      ["date", "time_utc", "meal", "food", "portion", "calories", "protein_g", "carbs_g", "fat_g", "fiber_g", "source"],
      ...rows.map((r) => [
        r.loggedDate,
        new Date(r.loggedAt).toISOString().slice(11, 16),
        r.mealSlot ?? "",
        r.name,
        r.quantity,
        r.calories,
        r.proteinG,
        r.carbsG,
        r.fatG,
        r.fiberG,
        r.source,
      ]),
    ]);
  } else if (type === "workouts") {
    const rows = await db
      .select({ score: wodScores, wodBody: wods.body })
      .from(wodScores)
      .leftJoin(wods, eq(wodScores.wodId, wods.id))
      .where(and(eq(wodScores.userId, userId), ...range(wodScores.loggedDate)))
      .orderBy(desc(wodScores.loggedDate), desc(wodScores.createdAt));
    csv = toCsv([
      ["date", "score", "result_type", "rx", "loads", "rpe", "notes", "source", "workout"],
      ...rows.map(({ score: s, wodBody }) => [
        s.loggedDate,
        s.score,
        s.resultType,
        s.rx ? "RX" : "scaled",
        s.loads ? JSON.stringify(s.loads) : "",
        s.rpe ?? "",
        s.notes ?? "",
        s.source,
        wodSnippet(wodBody),
      ]),
    ]);
  } else if (type === "benchmarks") {
    // Small table — the full set is the useful export; range ignored.
    const rows = await db
      .select()
      .from(benchmarks)
      .where(eq(benchmarks.userId, userId))
      .orderBy(benchmarks.category, benchmarks.name);
    csv = toCsv([
      ["category", "name", "value", "unit", "achieved_on", "notes"],
      ...rows.map((r) => [
        r.category,
        r.name,
        r.valueText,
        r.unit ?? "",
        r.achievedOn ?? "",
        r.notes ?? "",
      ]),
    ]);
  } else {
    return NextResponse.json({ error: "Unknown export type" }, { status: 400 });
  }

  const rangeSuffix = from || to ? `-${from ?? "start"}_${to ?? "now"}` : "";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="morsel-${type}${rangeSuffix}.csv"`,
    },
  });
}
