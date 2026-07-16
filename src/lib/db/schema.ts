import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  real,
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

export type DayTargetRow = typeof dayTargets.$inferSelect;

export type Profile = typeof profiles.$inferSelect;
export type Supplement = typeof supplements.$inferSelect;
export type FoodEntry = typeof foodEntries.$inferSelect;
export type NewFoodEntry = typeof foodEntries.$inferInsert;
export type WeightEntry = typeof weightEntries.$inferSelect;
