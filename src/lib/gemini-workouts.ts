import { GoogleGenAI } from "@google/genai";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  benchmarks,
  profiles,
  strategyChats,
  weightEntries,
  wodScores,
  wods,
  type StrategyChatMessage,
  type Wod,
} from "@/lib/db/schema";
import {
  ChatBenchmarkUpdateSchema,
  ChatLoggedSchema,
  ImportBenchmarkSchema,
  ImportResultSchema,
  chatTurnJsonSchema,
  workoutImportJsonSchema,
  type ChatTurn,
  type WorkoutImport,
} from "@/lib/schemas";

const MODEL = () => process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
// Chat turns are frequent and conversational — a cheaper tier is plenty
// (3-flash is ~3x cheaper than 3.5-flash both directions). Briefs stay on
// the stronger model: once a day, quality shows most there.
const CHAT_MODEL = () => process.env.GEMINI_CHAT_MODEL ?? "gemini-3-flash-preview";

let client: GoogleGenAI | null = null;
function ai(): GoogleGenAI {
  if (!client) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return client;
}

const truncate = (s: string, n: number) =>
  s.length > n ? `${s.slice(0, n)}…` : s;

/**
 * Last few coach-chat turns from a PREVIOUS workout's thread, so tomorrow's
 * brief can pick up where yesterday's conversation left off ("you said your
 * grip died…"). Excludes the current WOD — its own thread is sent separately.
 */
async function priorChatContext(userId: string, excludeWodId?: string): Promise<string> {
  const rows = await db
    .select({ role: strategyChats.role, content: strategyChats.content })
    .from(strategyChats)
    .where(
      excludeWodId
        ? and(eq(strategyChats.userId, userId), ne(strategyChats.wodId, excludeWodId))
        : eq(strategyChats.userId, userId),
    )
    .orderBy(desc(strategyChats.createdAt))
    .limit(8);
  if (rows.length === 0) return "";
  const lines = rows
    .reverse()
    .map((m) => `${m.role === "user" ? "Athlete" : "Coach"}: ${truncate(m.content, 350)}`)
    .join("\n");
  return `\n\n=== RECENT COACH CHAT (previous workout) ===\n${lines}`;
}

/**
 * Everything Gemini knows about the athlete, rebuilt from Postgres on every
 * call — there is no model-side memory. Compact lines keep the prompt small.
 */
export async function buildAthleteContext(
  userId: string,
  opts?: { excludeWodId?: string; includePriorChat?: boolean },
): Promise<string> {
  const [benchRows, scoreRows, weightRows, profileRows] = await Promise.all([
    db.select().from(benchmarks).where(eq(benchmarks.userId, userId)).orderBy(benchmarks.category, benchmarks.name),
    db
      .select({ score: wodScores, wodBody: wods.body })
      .from(wodScores)
      .leftJoin(wods, eq(wodScores.wodId, wods.id))
      .where(eq(wodScores.userId, userId))
      .orderBy(desc(wodScores.loggedDate), desc(wodScores.createdAt))
      .limit(20),
    db
      .select()
      .from(weightEntries)
      .where(eq(weightEntries.userId, userId))
      .orderBy(desc(weightEntries.loggedDate))
      .limit(5),
    db
      .select({ coachNotes: profiles.coachNotes })
      .from(profiles)
      .where(eq(profiles.userId, userId)),
  ]);

  const bench = benchRows.length
    ? benchRows
        .map(
          (b) =>
            `${b.category} · ${b.name}: ${b.valueText}${b.unit ? ` ${b.unit}` : ""}${b.achievedOn ? ` (${b.achievedOn})` : ""}${b.notes ? ` — ${truncate(b.notes, 80)}` : ""}`,
        )
        .join("\n")
    : "none recorded yet";

  const scores = scoreRows.length
    ? scoreRows
        .map(({ score: s, wodBody }) => {
          const loads = (s.loads ?? [])
            .map((l) => `${l.movement} ${l.weight}${l.unit}`)
            .join(", ");
          const workout = wodBody
            ? truncate(wodBody.replace(/[*_~]/g, "").replace(/\s+/g, " ").trim(), 110)
            : "unattached";
          return [
            `${s.loggedDate} · ${s.resultType} ${s.score} · ${s.rx ? "RX" : "Scaled"}`,
            loads && `loads: ${loads}`,
            s.rpe != null && `RPE ${s.rpe}`,
            s.notes && `note: ${truncate(s.notes, 90)}`,
            `wod: ${workout}`,
          ]
            .filter(Boolean)
            .join(" · ");
        })
        .join("\n")
    : "none logged yet";

  const weights = weightRows.length
    ? weightRows.map((w) => `${w.loggedDate}: ${w.weightKg} kg`).join(", ")
    : "unknown";

  const priorChat =
    opts?.includePriorChat === false
      ? ""
      : await priorChatContext(userId, opts?.excludeWodId);

  const notes = profileRows[0]?.coachNotes?.trim();
  const currentState = notes
    ? `\n\n=== ATHLETE'S CURRENT STATE (self-reported — follow these constraints) ===\n${truncate(notes, 600)}`
    : "";

  return `=== ATHLETE BENCHMARKS (PRs / 1RMs / skills) ===\n${bench}\n\n=== RECENT LOGGED RESULTS (newest first) ===\n${scores}\n\n=== RECENT BODYWEIGHT ===\n${weights}${currentState}${priorChat}`;
}

function briefPrompt(wod: Wod, athleteContext: string, athleteName: string): string {
  return `You are ${athleteName}'s CrossFit coach writing a private pre-workout brief for the workout below (scheduled for ${wod.wodDate}).

Structure the brief to MIRROR the workout's own parts — one "## " heading per part, named after it (e.g. "## Strength — Power Snatch", "## Metcon — 15' AMRAP"). Under 450 words of markdown.

For strength/skill parts:
- An explicit set-by-set scheme with concrete kg from the athlete's known 1RMs: "- Set 4 (2 reps): 41 kg".
- Ranges are good near the top; give a judgment rule for the last set ("only take this if the previous set felt dialed in").

For metcon parts, one bullet per movement plus a target:
- Barbell/load call: Rx or a specific scaled kg, and why, for THIS athlete.
- Rep break schemes per round ("3-3 on the 6s, 4-3-2 on the 9s").
- Name the hidden trap of the workout and how to pace around it.
- End the part with "- **Target:** …" — the concrete round/time to reach.

Close with "## Watch out" (the single biggest risk for THIS athlete). Do NOT include a warm-up section.

Then END the whole brief with ONE short check-in question to the athlete on its own line — recovery, soreness, or confidence — grounded in their recent results or the previous chat.

Rules: every number grounded in the athlete data (state the % when deriving from a 1RM); kg only; no generic advice; no preamble before the first heading.
BARBELL loads must be physically loadable: multiples of 5 kg by default, 2.5 kg steps only for heavy sets near max (~85%+) — never numbers like 61, 63 or 67 kg. Dumbbell/kettlebell loads may use their real denominations (22.5 kg DBs are fine).

=== THE WORKOUT ===
${wod.body}

${athleteContext}`;
}

export async function generateStrategy(
  wod: Wod,
  athleteContext: string,
  athleteName: string,
): Promise<{ content: string; model: string }> {
  const interaction = await ai().interactions.create({
    model: MODEL(),
    input: [{ type: "text", text: briefPrompt(wod, athleteContext, athleteName) }],
  });
  const content = interaction.output_text?.trim();
  if (!content) throw new Error("Empty response from Gemini");
  return { content, model: MODEL() };
}

export async function strategyChatTurn(
  wod: Wod,
  strategyContent: string,
  athleteContext: string,
  athleteName: string,
  thread: Pick<StrategyChatMessage, "role" | "content">[],
  message: string,
): Promise<ChatTurn> {
  const history = thread
    .map((m) => `${m.role === "user" ? "Athlete" : "Coach"}: ${m.content}`)
    .join("\n\n");

  const prompt = `You are ${athleteName}'s CrossFit coach. You wrote the pre-workout brief below for the workout on ${wod.wodDate}. The athlete may ask follow-up questions, request changes (injuries, time caps, equipment, energy) — or REPORT how the workout actually went.

Your reply: concise, specific, grounded in their data. For plan changes, give only the revised piece in markdown. When they report results, respond like a proud coach — name what was strategically smart, celebrate PRs against their stored benchmarks, and end with one short check-in question about recovery or what's next. When suggesting BARBELL loads: multiples of 5 kg by default, 2.5 kg steps only near max — never 61/63/67-style numbers; dumbbell/kettlebell denominations (22.5 kg) are fine.

Also fill the structured fields:
- "logged": ONLY when this message reports a COMPLETED workout result — capture the ACTUALS they did (score, weights used in kg, RX only if nothing was scaled), not the plan.
- "benchmarkUpdates": only when an actual in this message beats or newly establishes one of their stored benchmarks (compare against the benchmark list below); match the stored name.

=== THE WORKOUT ===
${wod.body}

=== YOUR BRIEF ===
${strategyContent}

${athleteContext}
${history ? `\n=== CONVERSATION SO FAR ===\n${history}\n` : ""}
Athlete: ${message}`;

  const interaction = await ai().interactions.create({
    model: CHAT_MODEL(),
    input: [{ type: "text", text: prompt }],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: chatTurnJsonSchema,
    },
  });
  const raw = interaction.output_text;
  if (!raw) throw new Error("Empty response from Gemini");
  // Lenient assembly (same boundary-handling as the importer): the reply is
  // required, but a malformed extraction field must never 502 the turn —
  // drop the invalid piece and keep coaching.
  const json = JSON.parse(raw) as Record<string, unknown>;
  const reply = typeof json.reply === "string" ? json.reply.trim() : "";
  if (!reply) throw new Error("Empty reply from Gemini");
  const logged = ChatLoggedSchema.safeParse(json.logged);
  const updates = Array.isArray(json.benchmarkUpdates)
    ? json.benchmarkUpdates.flatMap((u) => {
        const r = ChatBenchmarkUpdateSchema.safeParse(u);
        return r.success ? [r.data] : [];
      })
    : [];
  return {
    reply,
    logged: logged.success ? logged.data : undefined,
    benchmarkUpdates: updates.slice(0, 10),
  };
}

const IMPORT_PROMPT = `You are migrating an athlete's CrossFit history from a chat export into a structured tracker.
Extract two lists from the text below:
1. benchmarks — PRs/1RMs (category "lift"), named WOD results ("benchmark_wod"), gymnastics/skills maxes ("gymnastic"), and engine paces ("monostructural"). Keep the BEST/most recent value per movement.
2. results — individual dated workout results.
Rules:
- Convert all loads to kilograms.
- Never invent or estimate: omit optional fields you don't actually see; SKIP entries whose essentials are ambiguous.
- Skip entries whose VALUE is "unknown" — a name alone is not a benchmark. Never write the word "unknown" into any field; omit the field instead.
- Dates must be YYYY-MM-DD; omit achievedOn when unknown; month-only dates become the 1st of that month; skip results whose date is entirely unknown.
- Keep every notes field under 12 words. Be terse everywhere. Never repeat content.
- Respond ONLY with JSON matching the provided schema.

=== EXPORTED TEXT ===
`;

/**
 * Two-step import: this parses the pasted export into a preview the user
 * confirms before anything is written. Rows that fail validation are
 * dropped (and counted) rather than failing the whole batch.
 */
export async function parseWorkoutImport(text: string): Promise<WorkoutImport> {
  const interaction = await ai().interactions.create({
    model: MODEL(),
    input: [{ type: "text", text: `${IMPORT_PROMPT}${text}` }],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: workoutImportJsonSchema,
    },
  });
  const raw = interaction.output_text;
  if (!raw) throw new Error("Empty response from Gemini");
  const parsed = JSON.parse(raw) as { benchmarks?: unknown[]; results?: unknown[] };

  let dropped = 0;
  const cleanBenchmarks = (parsed.benchmarks ?? []).flatMap((b) => {
    const r = ImportBenchmarkSchema.safeParse(b);
    if (!r.success) {
      dropped++;
      return [];
    }
    return [r.data];
  });
  const cleanResults = (parsed.results ?? []).flatMap((s) => {
    const r = ImportResultSchema.safeParse(s);
    if (!r.success) {
      dropped++;
      return [];
    }
    return [r.data];
  });
  return { benchmarks: cleanBenchmarks, results: cleanResults, dropped };
}
