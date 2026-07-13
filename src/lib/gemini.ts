import { GoogleGenAI } from "@google/genai";
import {
  FoodAnalysisSchema,
  foodAnalysisJsonSchema,
  type FoodAnalysis,
} from "@/lib/schemas";

const MODEL = () => process.env.GEMINI_MODEL ?? "gemini-3.5-flash";

let client: GoogleGenAI | null = null;
function ai(): GoogleGenAI {
  if (!client) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return client;
}

const NUTRITION_PROMPT = `You are a meticulous nutrition estimator for a personal calorie-tracking app.
Estimate calories, macros, and dietary fiber for the food described. Rules:
- Quantities may use metric shorthand ("200gm", "half kg") or household units ("1 bowl", "2 rotis").
- The user often eats Indian cuisine; use typical Indian preparations and portion sizes when ambiguous.
- Assume cooked weight unless stated otherwise.
- Split multi-food descriptions into separate items (they may be joined with "and"/"+" or listed one per line).
- Use realistic mid-range estimates; mark confidence "low" when guessing portion size.
- Respond ONLY with JSON matching the provided schema.`;

const PHOTO_PROMPT = `${NUTRITION_PROMPT}
Identify every distinct food visible in this photo and estimate the portion actually shown (use plate/bowl/hand scale cues).`;

const RESPONSE_FORMAT = {
  type: "text",
  mime_type: "application/json",
  schema: foodAnalysisJsonSchema,
} as const;

function parse(outputText: string | undefined): FoodAnalysis {
  if (!outputText) throw new Error("Empty response from Gemini");
  return FoodAnalysisSchema.parse(JSON.parse(outputText));
}

export async function analyzeFoodText(text: string): Promise<FoodAnalysis> {
  const interaction = await ai().interactions.create({
    model: MODEL(),
    input: [{ type: "text", text: `${NUTRITION_PROMPT}\n\nFood description: "${text}"` }],
    response_format: RESPONSE_FORMAT,
  });
  return parse(interaction.output_text);
}

export async function analyzeFoodImage(
  base64Data: string,
  mimeType: string,
  hint?: string,
): Promise<FoodAnalysis> {
  const promptText = hint ? `${PHOTO_PROMPT}\nUser note about the photo: "${hint}"` : PHOTO_PROMPT;
  const interaction = await ai().interactions.create({
    model: MODEL(),
    input: [
      { type: "text", text: promptText },
      { type: "image", mime_type: mimeType, data: base64Data },
    ],
    response_format: RESPONSE_FORMAT,
  });
  return parse(interaction.output_text);
}
