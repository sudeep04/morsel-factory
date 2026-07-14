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

export const ProfileInputSchema = z.object({
  heightCm: z.number().min(80).max(250).nullable(),
  weightKg: z.number().min(20).max(400).nullable(),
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
