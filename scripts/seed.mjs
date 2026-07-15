// Dev-only: seeds the local PGlite database with a profile and two weeks of
// realistic meals for the dev user. Run with the app server STOPPED.
// Usage: node scripts/seed.mjs <userId>
import { PGlite } from "@electric-sql/pglite";

const userId = process.argv[2];
if (!userId) {
  console.error("usage: node scripts/seed.mjs <userId>");
  process.exit(1);
}

const db = new PGlite("./.pglite");

await db.query(
  `insert into profiles (user_id, height_cm, weight_kg, age, sex, activity_level, timezone)
   values ($1, 175, 78, 30, 'male', 'moderate', 'Asia/Kolkata')
   on conflict (user_id) do update set height_cm=175, weight_kg=78, age=30, sex='male', activity_level='moderate'`,
  [userId],
);

// Rotating menu of realistic Indian meals [name, qty, kcal, P, C, F, Fiber]
const breakfasts = [
  ["Masala Oats", "1 bowl", 220, 8, 38, 5, 6],
  ["2 Idlis with Sambar", "2 idlis + 1 bowl", 260, 9, 48, 4, 5],
  ["Poha with Peanuts", "1 plate", 290, 7, 45, 9, 4],
  ["2 Eggs Bhurji + Toast", "2 eggs + 1 slice", 310, 18, 18, 18, 1.5],
];
const lunches = [
  ["2 Rotis with Dal Tadka", "2 rotis + 1 bowl", 320, 13, 54, 6, 11],
  ["Rice with Rajma", "1 plate", 420, 15, 72, 7, 13],
  ["Chicken Curry with Rice", "1 bowl + 1 cup", 480, 32, 48, 16, 3],
  ["Paneer Bhurji + 2 Chapatis", "150g + 2 chapatis", 450, 24, 42, 20, 6],
];
const dinners = [
  ["Grilled Chicken Breast", "200 g", 330, 62, 0, 7, 0],
  ["Dal Khichdi", "1 big bowl", 380, 14, 62, 8, 9],
  ["Fish Curry with Rice", "1 bowl + 1 cup", 410, 28, 46, 12, 3],
  ["Veg Pulao with Raita", "1 plate + 1 bowl", 390, 11, 62, 11, 7],
];
const snacks = [
  ["Whole Milk Curd", "1 bowl", 100, 5, 6, 6, 0],
  ["Banana", "1 medium", 105, 1.3, 27, 0.4, 3],
  ["Handful of Almonds", "20 g", 116, 4, 4, 10, 2.5],
  ["Masala Chai", "1 cup", 60, 2, 8, 2.5, 0],
];
const sources = ["text", "photo", "repeat"];

// Days: the last 14 calendar days through today (IST)
const todayIST = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const days = [];
for (let back = 13; back >= 0; back--) {
  const d = new Date(`${todayIST}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - back);
  days.push(d.toISOString().slice(0, 10));
}

// Idempotent: clear this user's tracked data in the window before seeding
await db.query(`delete from food_entries where user_id = $1 and logged_date >= $2`, [userId, days[0]]);
await db.query(`delete from water_log where user_id = $1 and date >= $2`, [userId, days[0]]);
await db.query(`delete from weight_entries where user_id = $1 and logged_date >= $2`, [userId, days[0]]);
// e2e's Remove-from-usuals test hides one dish per run — reset so Usuals repopulates
await db.query(`delete from hidden_usuals where user_id = $1`, [userId]);

let n = 0;
for (const day of days) {
  const meals = [
    [breakfasts[n % 4], "08:30", "breakfast"],
    [lunches[(n + 1) % 4], "13:15", "lunch"],
    [snacks[n % 4], "17:00", "snacks"],
    [dinners[(n + 2) % 4], "20:30", "dinner"],
  ];
  // skip dinner on one mid-window day for realism (never today)
  const chosen = n === 4 ? meals.slice(0, 3) : meals;
  for (const [[name, qty, kcal, p, c, f, fb], time, slot] of chosen) {
    await db.query(
      `insert into food_entries (user_id, name, quantity, calories, protein_g, carbs_g, fat_g, fiber_g, source, meal_slot, logged_at, logged_date)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::timestamptz, $12)`,
      [userId, name, qty, kcal, p, c, f, fb, sources[n % 3], slot, `${day}T${time}:00+05:30`, day],
    );
  }
  // water: 4-8 glasses per day
  await db.query(
    `insert into water_log (user_id, date, glasses) values ($1, $2, $3)
     on conflict (user_id, date) do update set glasses = $3`,
    [userId, day, 4 + (n % 5)],
  );
  // weight: every other day, drifting down 79.2 -> ~78
  if (n % 2 === 0) {
    await db.query(
      `insert into weight_entries (user_id, weight_kg, logged_at, logged_date)
       values ($1, $2, $3::timestamptz, $4)`,
      [userId, Math.round((79.2 - n * 0.09) * 10) / 10, `${day}T07:30:00+05:30`, day],
    );
  }
  n++;
}

const count = await db.query("select count(*)::int as c from food_entries where user_id = $1", [userId]);
console.log("entries for user:", count.rows[0].c);
await db.close();
