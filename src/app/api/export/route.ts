import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { foodEntries, waterLog, weightEntries } from "@/lib/db/schema";

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const type = new URL(req.url).searchParams.get("type") ?? "food";
  let csv: string;

  if (type === "weight") {
    const rows = await db
      .select()
      .from(weightEntries)
      .where(eq(weightEntries.userId, userId))
      .orderBy(desc(weightEntries.loggedDate));
    csv = toCsv([
      ["date", "weight_kg"],
      ...rows.map((r) => [r.loggedDate, r.weightKg]),
    ]);
  } else if (type === "water") {
    const rows = await db
      .select()
      .from(waterLog)
      .where(eq(waterLog.userId, userId))
      .orderBy(desc(waterLog.date));
    csv = toCsv([
      ["date", "glasses", "ml"],
      ...rows.map((r) => [r.date, r.glasses, r.glasses * 250]),
    ]);
  } else if (type === "food") {
    const rows = await db
      .select()
      .from(foodEntries)
      .where(eq(foodEntries.userId, userId))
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
  } else {
    return NextResponse.json({ error: "Unknown export type" }, { status: 400 });
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="morsel-${type}.csv"`,
    },
  });
}
