import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

// ---------- Auth.js adapter tables ----------

export const users = pgTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [
    primaryKey({ columns: [account.provider, account.providerAccountId] }),
  ],
);

// Unused with the JWT session strategy but required by the Drizzle adapter.
export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })],
);

// ---------- App tables ----------

export const activityLevels = [
  "sedentary",
  "light",
  "moderate",
  "active",
  "very_active",
] as const;
export type ActivityLevel = (typeof activityLevels)[number];

export const profiles = pgTable("profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  heightCm: real("height_cm"),
  weightKg: real("weight_kg"),
  age: integer("age"),
  sex: text("sex", { enum: ["male", "female"] }),
  activityLevel: text("activity_level", { enum: activityLevels })
    .notNull()
    .default("sedentary"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  // null target = "follow the TDEE suggestion"; non-null = user override
  calorieTarget: integer("calorie_target"),
  proteinTargetG: integer("protein_target_g"),
  carbsTargetG: integer("carbs_target_g"),
  fatTargetG: integer("fat_target_g"),
  // Home widget visibility
  showWater: boolean("show_water").notNull().default(true),
  showWeight: boolean("show_weight").notNull().default(true),
  // Day-type targets (rest / training / heavy) — values live in day_targets
  trainingMode: boolean("training_mode").notNull().default(false),
  // Heavy is opt-in: off = just Rest + Training
  heavyDayEnabled: boolean("heavy_day_enabled").notNull().default(false),
  // Weekly day-type preset: 7 comma-separated types, Monday-first (null = none)
  weeklySchedule: text("weekly_schedule"),
  // Workout tracking (Train tab)
  workoutsEnabled: boolean("workouts_enabled").notNull().default(false),
  weightUnit: text("weight_unit").notNull().default("kg"),
  // Self-reported current state (injuries, constraints, focus) — injected
  // into every brief/chat so the coach adapts ("doing DU singles only").
  coachNotes: text("coach_notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const entrySources = ["text", "photo", "repeat"] as const;
export type EntrySource = (typeof entrySources)[number];

export const mealSlots = ["breakfast", "lunch", "snacks", "dinner"] as const;
export type MealSlot = (typeof mealSlots)[number];

export const foodEntries = pgTable(
  "food_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    quantity: text("quantity").notNull(), // display descriptor: "200 g", "1 bowl"
    calories: real("calories").notNull(),
    proteinG: real("protein_g").notNull(),
    carbsG: real("carbs_g").notNull(),
    fatG: real("fat_g").notNull(),
    fiberG: real("fiber_g").notNull().default(0),
    source: text("source", { enum: entrySources }).notNull(),
    // Nullable for pre-slot rows; the app infers from logged_at when null.
    mealSlot: text("meal_slot", { enum: mealSlots }),
    loggedAt: timestamp("logged_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Calendar day in the user's timezone, computed at insert time. All
    // "today" and weekly aggregates group by this — no runtime tz math.
    loggedDate: date("logged_date").notNull(),
  },
  (t) => [
    index("idx_entries_user_date").on(t.userId, t.loggedDate),
    index("idx_entries_user_name").on(t.userId, t.name),
  ],
);

// Usuals are derived from history; this hides specific (name, quantity)
// combos from the derived list without touching the underlying entries.
export const hiddenUsuals = pgTable(
  "hidden_usuals",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    quantity: text("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.name, t.quantity] })],
);

export const waterLog = pgTable(
  "water_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    glasses: integer("glasses").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date] })],
);

export const weightEntries = pgTable(
  "weight_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    weightKg: real("weight_kg").notNull(),
    loggedAt: timestamp("logged_at", { withTimezone: true }).notNull().defaultNow(),
    loggedDate: date("logged_date").notNull(),
  },
  (t) => [index("idx_weight_user_date").on(t.userId, t.loggedDate)],
);

export const supplements = pgTable("supplements", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const supplementLog = pgTable(
  "supplement_log",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    supplementId: uuid("supplement_id")
      .notNull()
      .references(() => supplements.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.supplementId, t.date] })],
);

export const dayTypes = ["rest", "training", "heavy"] as const;
export type DayType = (typeof dayTypes)[number];

// A row is an EXPLICIT day-type choice (overrides the weekly schedule);
// absence of a row falls through to the schedule, then rest.
export const trainingDays = pgTable(
  "training_days",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    dayType: text("day_type", { enum: ["rest", "training", "heavy"] })
      .notNull()
      .default("training"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date] })],
);

// Per-day-type targets, editable in Settings when training mode is on.
export const dayTargets = pgTable(
  "day_targets",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dayType: text("day_type", { enum: dayTypes }).notNull(),
    calories: integer("calories").notNull(),
    proteinG: integer("protein_g").notNull(),
    carbsG: integer("carbs_g").notNull(),
    fatG: integer("fat_g").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dayType] })],
);

// ---------- Workout tracking ----------

export const wodStatuses = ["scheduled", "canceled"] as const;
export type WodStatus = (typeof wodStatuses)[number];

// WODs ingested from the coach's scheduler app. Shared across users — the
// whole gym does the same workout; per-user data lives in wod_scores.
export const wods = pgTable(
  "wods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The scheduler's messageId; upsert key so edits/re-sends stay one row.
    externalId: text("external_id").notNull().unique(),
    body: text("body").notNull(),
    // The date the workout is FOR (an 8:45 PM dispatch announces tomorrow).
    wodDate: date("wod_date").notNull(),
    sendAt: timestamp("send_at", { withTimezone: true }),
    // False for plain announcements sent through the same scheduler.
    isWod: boolean("is_wod").notNull().default(false),
    status: text("status", { enum: wodStatuses }).notNull().default("scheduled"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_wods_date").on(t.wodDate)],
);

export const wodResultTypes = [
  "time",
  "reps",
  "rounds_reps",
  "load",
  "other",
] as const;
export type WodResultType = (typeof wodResultTypes)[number];

export type WodLoad = { movement: string; weight: number; unit: string };

export const scoreSources = ["manual", "chat", "import"] as const;
export type ScoreSource = (typeof scoreSources)[number];

export const wodScores = pgTable(
  "wod_scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Nullable: a score can outlive its WOD row (or be logged without one).
    wodId: uuid("wod_id").references(() => wods.id, { onDelete: "set null" }),
    loggedDate: date("logged_date").notNull(),
    resultType: text("result_type", { enum: wodResultTypes }).notNull(),
    // Display form: "12:34", "10+4", "3RM 140kg"
    score: text("score").notNull(),
    // Normalized values for trends; null when not applicable.
    scoreSeconds: integer("score_seconds"),
    reps: integer("reps"),
    rx: boolean("rx").notNull().default(false),
    loads: jsonb("loads").$type<WodLoad[]>(),
    rpe: smallint("rpe"),
    notes: text("notes"),
    // Where the entry came from: the form, a chat report, or the importer.
    source: text("source", { enum: scoreSources }).notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_wod_scores_user_date").on(t.userId, t.loggedDate)],
);

export const benchmarkCategories = [
  "lift",
  "benchmark_wod",
  "gymnastic",
  "monostructural",
] as const;
export type BenchmarkCategory = (typeof benchmarkCategories)[number];

// PRs / 1RMs / benchmark WOD results — upserted by (user, category, name).
export const benchmarks = pgTable(
  "benchmarks",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: text("category", { enum: benchmarkCategories }).notNull(),
    name: text("name").notNull(),
    // Numeric twin of valueText when it parses (kg, seconds, reps) for trends.
    valueNumeric: real("value_numeric"),
    valueText: text("value_text").notNull(),
    unit: text("unit"),
    achievedOn: date("achieved_on"),
    notes: text("notes"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.category, t.name] })],
);

export const strategyStatuses = ["ready", "error"] as const;
export type StrategyStatus = (typeof strategyStatuses)[number];

// Gemini-generated pre-workout briefs; error rows keep the failure visible
// so the UI can offer a retry instead of showing nothing.
export const workoutStrategies = pgTable(
  "workout_strategies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    wodId: uuid("wod_id")
      .notNull()
      .references(() => wods.id, { onDelete: "cascade" }),
    wodDate: date("wod_date").notNull(),
    content: text("content"),
    model: text("model"),
    status: text("status", { enum: strategyStatuses }).notNull().default("ready"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_strategies_user_date").on(t.userId, t.wodDate)],
);

export const chatRoles = ["user", "model"] as const;
export type ChatRole = (typeof chatRoles)[number];

// Follow-up conversation about a strategy ("swap the presses, shoulder's
// tweaked") — one thread per user per WOD, resent to Gemini each turn.
export const strategyChats = pgTable(
  "strategy_chats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    wodId: uuid("wod_id")
      .notNull()
      .references(() => wods.id, { onDelete: "cascade" }),
    role: text("role", { enum: chatRoles }).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_strategy_chats_user_wod").on(t.userId, t.wodId)],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.endpoint] })],
);

export type DayTargetRow = typeof dayTargets.$inferSelect;

export type Profile = typeof profiles.$inferSelect;
export type Supplement = typeof supplements.$inferSelect;
export type FoodEntry = typeof foodEntries.$inferSelect;
export type NewFoodEntry = typeof foodEntries.$inferInsert;
export type WeightEntry = typeof weightEntries.$inferSelect;
export type Wod = typeof wods.$inferSelect;
export type WodScore = typeof wodScores.$inferSelect;
export type NewWodScore = typeof wodScores.$inferInsert;
export type Benchmark = typeof benchmarks.$inferSelect;
export type WorkoutStrategy = typeof workoutStrategies.$inferSelect;
export type StrategyChatMessage = typeof strategyChats.$inferSelect;
// "Row" suffix: avoids clashing with the DOM's PushSubscription type in
// files that handle real browser subscriptions.
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
