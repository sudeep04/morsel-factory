import { z } from "zod";

/**
 * Structured-output contract with Gemini. The JSON Schema is hand-written
 * (the Gemini API accepts a JSON Schema subset); the zod schema validates
 * what comes back. Keep the two in sync.
 */

export const foodAnalysisJsonSchema = {
  type: "object",
  properties: {
    items: {
      type: "array",
      description: "One entry per distinct food item identified.",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Short display name of the food, e.g. 'Grilled chicken breast'",
          },
          quantity: {
            type: "string",
            description: "Human-readable portion, e.g. '200 g', '1 bowl', '2 rotis'",
          },
          calories: { type: "number", description: "Estimated kcal for this portion" },
          protein_g: { type: "number", description: "Protein in grams" },
          carbs_g: { type: "number", description: "Carbohydrates in grams" },
          fat_g: { type: "number", description: "Fat in grams" },
          fiber_g: { type: "number", description: "Dietary fiber in grams" },
          confidence: {
            type: "string",
            enum: ["high", "medium", "low"],
            description: "How confident the estimate is",
          },
        },
        required: ["name", "quantity", "calories", "protein_g", "carbs_g", "fat_g", "fiber_g", "confidence"],
      },
    },
  },
  required: ["items"],
} as const;

export const AnalyzedItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.string().min(1),
  calories: z.number().min(0),
  protein_g: z.number().min(0),
  carbs_g: z.number().min(0),
  fat_g: z.number().min(0),
  fiber_g: z.number().min(0).default(0),
  confidence: z.enum(["high", "medium", "low"]).default("medium"),
});

export const FoodAnalysisSchema = z.object({
  items: z.array(AnalyzedItemSchema),
});

export type AnalyzedItem = z.infer<typeof AnalyzedItemSchema>;
export type FoodAnalysis = z.infer<typeof FoodAnalysisSchema>;

/** What the client sends to be saved (post user confirmation/edits). */
export const SaveItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.string().trim().min(1).max(60),
  calories: z.number().min(0).max(10000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(1500),
  fatG: z.number().min(0).max(1000),
  fiberG: z.number().min(0).max(300).default(0),
});
export type SaveItem = z.infer<typeof SaveItemSchema>;

/** Plausible body weight in kg; the weight sheet checks it before saving too. */
export const WEIGHT_MIN_KG = 20;
export const WEIGHT_MAX_KG = 400;

export const ProfileInputSchema = z.object({
  heightCm: z.number().min(80).max(250).nullable(),
  weightKg: z.number().min(WEIGHT_MIN_KG).max(WEIGHT_MAX_KG).nullable(),
  age: z.number().int().min(10).max(110).nullable(),
  sex: z.enum(["male", "female"]).nullable(),
  activityLevel: z.enum(["sedentary", "light", "moderate", "active", "very_active"]),
  timezone: z.string().min(1).max(64),
  calorieTarget: z.number().int().min(800).max(8000).nullable(),
  proteinTargetG: z.number().int().min(0).max(1000).nullable(),
  carbsTargetG: z.number().int().min(0).max(1500).nullable(),
  fatTargetG: z.number().int().min(0).max(1000).nullable(),
  // optional (not defaulted): absent means "leave unchanged" — the profile
  // form doesn't manage this, setTrainingPrefs does
  trainingMode: z.boolean().optional(),
});

export const DayTargetSetSchema = z.object({
  calories: z.number().int().min(800).max(10000),
  proteinG: z.number().int().min(0).max(1000),
  carbsG: z.number().int().min(0).max(1500),
  fatG: z.number().int().min(0).max(1000),
});

export const DayTargetsInputSchema = z.object({
  rest: DayTargetSetSchema,
  training: DayTargetSetSchema,
  heavy: DayTargetSetSchema,
});
export type DayTargetsInput = z.infer<typeof DayTargetsInputSchema>;
export type ProfileInput = z.infer<typeof ProfileInputSchema>;

// ---------- Workout history import (Gemini structured output) ----------

export const workoutImportJsonSchema = {
  type: "object",
  properties: {
    benchmarks: {
      type: "array",
      description: "PRs, 1RMs, benchmark WOD results, and skills.",
      items: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["lift", "benchmark_wod", "gymnastic", "monostructural"],
          },
          name: { type: "string", description: "e.g. 'Back squat', 'Fran'" },
          valueText: {
            type: "string",
            description: "The value as text: '140', '4:55', '25'. Kilograms for loads.",
          },
          unit: { type: "string", description: "kg, reps, cal — omit if none" },
          achievedOn: {
            type: "string",
            description: "YYYY-MM-DD; omit when unknown — never guess",
          },
          notes: { type: "string" },
        },
        required: ["category", "name", "valueText"],
      },
    },
    results: {
      type: "array",
      description: "Individual dated workout results from the history.",
      items: {
        type: "object",
        properties: {
          loggedDate: { type: "string", description: "YYYY-MM-DD; skip results with unknown dates" },
          resultType: {
            type: "string",
            enum: ["time", "reps", "rounds_reps", "load", "other"],
          },
          score: { type: "string", description: "'12:34', '10+4', '3RM 140kg'" },
          rx: { type: "boolean" },
          workout: { type: "string", description: "Short description of the workout itself" },
          loads: {
            type: "array",
            items: {
              type: "object",
              properties: {
                movement: { type: "string" },
                weight: { type: "number" },
                // kg only here (the prompt demands conversion); the zod
                // side stays permissive so a stray lb row saves, not drops.
                unit: { type: "string", enum: ["kg"] },
              },
              required: ["movement", "weight", "unit"],
            },
          },
          rpe: { type: "integer", description: "1-10, omit if unknown" },
          notes: { type: "string" },
        },
        required: ["loggedDate", "resultType", "score"],
      },
    },
  },
  required: ["benchmarks", "results"],
} as const;

export const ImportBenchmarkSchema = z.object({
  category: z.enum(["lift", "benchmark_wod", "gymnastic", "monostructural"]),
  name: z.string().trim().min(1).max(60),
  valueText: z.string().trim().min(1).max(30),
  unit: z.string().trim().max(10).optional(),
  achievedOn: z.iso.date().optional(),
  notes: z.string().trim().max(300).optional(),
});

export const ImportResultSchema = z.object({
  loggedDate: z.iso.date(),
  resultType: z.enum(["time", "reps", "rounds_reps", "load", "other"]),
  score: z.string().trim().min(1).max(40),
  rx: z.boolean().default(false),
  workout: z.string().trim().max(300).optional(),
  loads: z
    .array(
      z.object({
        movement: z.string().trim().min(1).max(60),
        weight: z.number().positive().max(1000),
        unit: z.enum(["kg", "lb"]),
      }),
    )
    .max(12)
    .optional(),
  rpe: z.number().int().min(1).max(10).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export type ImportBenchmark = z.infer<typeof ImportBenchmarkSchema>;
export type ImportResult = z.infer<typeof ImportResultSchema>;

export interface WorkoutImport {
  benchmarks: ImportBenchmark[];
  results: ImportResult[];
  dropped: number;
}

// ---------- Coach chat turn (reply + auto-log extraction) ----------

export const chatTurnJsonSchema = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description: "Your conversational coach reply, markdown. Always present.",
    },
    logged: {
      type: "object",
      description:
        "ONLY when the athlete reports a COMPLETED workout result in THIS message (score/rounds/time actually achieved). Omit for questions, plans, or partial chatter.",
      properties: {
        resultType: {
          type: "string",
          enum: ["time", "reps", "rounds_reps", "load", "other"],
        },
        score: { type: "string", description: "'9:31', '4+8', '3RM 50kg'" },
        rx: { type: "boolean", description: "false when they scaled anything" },
        loads: {
          type: "array",
          description: "Actual weights they used (kg), from the message",
          items: {
            type: "object",
            properties: {
              movement: { type: "string" },
              weight: { type: "number" },
              unit: { type: "string", enum: ["kg"] },
            },
            required: ["movement", "weight", "unit"],
          },
        },
        rpe: { type: "integer", description: "1-10, only if stated" },
        notes: {
          type: "string",
          description: "One-line summary of how it went, in the athlete's words",
        },
      },
      required: ["resultType", "score", "rx"],
    },
    benchmarkUpdates: {
      type: "array",
      description:
        "New PRs evident in THIS message that beat (or newly establish) a stored benchmark — e.g. they lifted 50 kg and their stored 1RM is 45 kg. Empty array when none. Never invent.",
      items: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["lift", "benchmark_wod", "gymnastic", "monostructural"],
          },
          name: { type: "string", description: "Match the stored benchmark's name when updating it" },
          valueText: { type: "string" },
          unit: { type: "string" },
        },
        required: ["category", "name", "valueText"],
      },
    },
  },
  required: ["reply", "benchmarkUpdates"],
} as const;

export const ChatLoggedSchema = z.object({
  resultType: z.enum(["time", "reps", "rounds_reps", "load", "other"]),
  score: z.string().trim().min(1).max(40),
  rx: z.boolean(),
  // kg-only in the JSON schema (prompt demands conversion); permissive here
  // so a stray lb row saves rather than drops — same pattern as import.
  loads: z
    .array(
      z.object({
        movement: z.string().trim().min(1).max(60),
        weight: z.number().positive().max(1000),
        unit: z.enum(["kg", "lb"]),
      }),
    )
    .max(12)
    .optional(),
  rpe: z.number().int().min(1).max(10).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const ChatBenchmarkUpdateSchema = z.object({
  category: z.enum(["lift", "benchmark_wod", "gymnastic", "monostructural"]),
  name: z.string().trim().min(1).max(60),
  valueText: z.string().trim().min(1).max(30),
  unit: z.string().trim().max(10).optional(),
});

export const ChatTurnSchema = z.object({
  reply: z.string().min(1),
  logged: ChatLoggedSchema.optional(),
  benchmarkUpdates: z.array(ChatBenchmarkUpdateSchema).max(10).default([]),
});

export type ChatLogged = z.infer<typeof ChatLoggedSchema>;
export type ChatTurn = z.infer<typeof ChatTurnSchema>;
