import { NextResponse } from "next/server";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { wods } from "@/lib/db/schema";
import { briefAllAthletesForWod } from "@/lib/briefing";

export const dynamic = "force-dynamic";
// The response returns immediately (the scheduler webhook has a 5s
// timeout); brief generation continues in after() — allow it time.
export const maxDuration = 300;

// Machine endpoint: called by the coach's scheduler app, not a browser.
// Auth is a shared bearer secret — no session exists on this path.
const upsertSchema = z.object({
  action: z.enum(["add", "edit"]),
  externalId: z.string().min(1).max(128),
  body: z.string().min(1).max(8000),
  wodDate: z.iso.date(),
  isWod: z.boolean().default(false),
  sendDate: z.iso.datetime({ offset: true }).optional(),
});

const deleteSchema = z.object({
  action: z.literal("delete"),
  externalId: z.string().min(1).max(128),
});

const ingestSchema = z.discriminatedUnion("action", [upsertSchema, deleteSchema]);

export async function POST(req: Request) {
  const secret = process.env.WOD_INGEST_SECRET;
  if (!secret) {
    console.error("wod/ingest: WOD_INGEST_SECRET is not configured");
    return NextResponse.json({ error: "Ingest not configured" }, { status: 503 });
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await req.json().catch(() => null);
  const parsed = ingestSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid payload",
        issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      },
      { status: 400 },
    );
  }
  const input = parsed.data;

  try {
    if (input.action === "delete") {
      // Soft-cancel: keep the row so logged scores retain their workout.
      await db
        .update(wods)
        .set({ status: "canceled", updatedAt: new Date() })
        .where(eq(wods.externalId, input.externalId));
    } else {
      // add and edit are one idempotent upsert — an edit of an id we never
      // saw (or a re-sent add) must not fail or duplicate.
      const prevRows = await db
        .select({ body: wods.body })
        .from(wods)
        .where(eq(wods.externalId, input.externalId))
        .limit(1);
      const isNew = prevRows.length === 0;
      const bodyChanged = !isNew && prevRows[0].body !== input.body;

      const sendAt = input.sendDate ? new Date(input.sendDate) : null;
      const upserted = await db
        .insert(wods)
        .values({
          externalId: input.externalId,
          body: input.body,
          wodDate: input.wodDate,
          sendAt,
          isWod: input.isWod,
        })
        .onConflictDoUpdate({
          target: wods.externalId,
          set: {
            body: input.body,
            wodDate: input.wodDate,
            sendAt,
            isWod: input.isWod,
            status: "scheduled",
            updatedAt: new Date(),
          },
        })
        .returning();

      // The moment the coach posts (or materially edits) a WOD, write the
      // briefs and push — after() runs once the webhook response is sent,
      // so the scheduler's 5s timeout never waits on Gemini. The nightly
      // cron remains the idempotent safety net; per-athlete today/tomorrow
      // windows are enforced inside the helper (queued-ahead posts no-op).
      const row = upserted[0];
      if (row?.isWod && (isNew || bodyChanged)) {
        after(async () => {
          try {
            const r = await briefAllAthletesForWod(row, {
              force: bodyChanged,
            });
            console.log(
              `ingest briefing (${row.externalId}${bodyChanged ? ", edited" : ""}):`,
              JSON.stringify(r),
            );
          } catch (err) {
            console.error("ingest briefing failed:", err);
          }
        });
      }
    }
    return NextResponse.json({ ok: true, action: input.action });
  } catch (err) {
    console.error("wod/ingest failed:", err);
    return NextResponse.json({ error: "Ingest failed" }, { status: 500 });
  }
}
