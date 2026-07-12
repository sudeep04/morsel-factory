// Full end-to-end UI test against a running local server with AUTH_DEV_LOGIN.
// Usage: node scripts/e2e.mjs
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const OUT = "/tmp/morsel-e2e";
mkdirSync(OUT, { recursive: true });
const BASE = "http://localhost:3000";

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ FAIL: ${name}`);
  }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 14 Pro"], colorScheme: "dark" });
const page = await ctx.newPage();

console.log("1. Auth");
await page.goto(BASE, { waitUntil: "networkidle" });
check("unauthenticated / redirects to /login", page.url().includes("/login"));
await page.getByText("Dev login (local only)").click();
await page.waitForURL(BASE + "/", { timeout: 15000 });
check("dev login lands on home", true);

console.log("2. Home");
await page.waitForTimeout(1700);
check("streak chip visible", await page.getByText(/-day streak/).isVisible());
check("calorie ring shows kcal left", await page.getByText("kcal left").isVisible());
const slots = ["Breakfast", "Lunch", "Snacks", "Dinner"];
for (const s of slots) {
  check(`meal slot section: ${s}`, await page.getByRole("heading", { name: s }).isVisible());
}
await page.screenshot({ path: `${OUT}/1-home.png` });

console.log("3. Water tracker");
// Pick a target level different from the current one (tapping the current
// last-filled glass toggles it off, by design), so the test is state-independent.
const waterBefore = (await page.locator("text=/ml|L/").first().textContent()) ?? "0 ml";
const currentMl = waterBefore.includes("L")
  ? parseFloat(waterBefore) * 1000
  : parseInt(waterBefore);
const targetLevel = Math.round(currentMl / 250) === 5 ? 4 : 5;
const expected = targetLevel === 5 ? "1.25 L" : "1 L";
await page.getByLabel(`${targetLevel} glasses`).click();
await page.waitForTimeout(1200);
const waterAfter = await page.locator("text=/ml|L/").first().textContent();
check(`water updates on tap (${waterBefore} -> ${waterAfter})`, waterAfter?.includes(expected) ?? false);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(800);
check(
  "water persists after reload",
  ((await page.locator("text=/ml|L/").first().textContent()) ?? "").includes(expected),
);

console.log("4. Slot-aware add: Breakfast + -> Gemini describe -> confirm");
await page.getByLabel("Add to Breakfast").click();
await page.waitForURL("**/add?slot=breakfast", { timeout: 10000 });
check("slot + navigates to /add?slot=breakfast", true);
await page.waitForSelector("text=Log Breakfast", { timeout: 10000 }); // skeleton streams first
check("header shows Log Breakfast", true);
await page.getByRole("button", { name: "Describe" }).click();
await page.getByPlaceholder("What did you eat?").fill("2 boiled eggs");
await page.getByLabel("Analyze").click();
await page.waitForSelector("text=Look right?", { timeout: 45000 });
check("Gemini analysis returned confirm sheet", true);
const bfChip = page.locator("button", { hasText: "Breakfast" }).last();
check(
  "Breakfast slot pre-selected in sheet",
  ((await bfChip.getAttribute("class")) ?? "").includes("border-apricot"),
);
await page.screenshot({ path: `${OUT}/2-confirm-slot.png` });
await page.getByRole("button", { name: /^Log / }).click();
await page.waitForURL(BASE + "/", { timeout: 15000 });
await page.waitForTimeout(1200);
const bfSection = page.locator("section", { has: page.getByRole("heading", { name: "Breakfast" }) });
check("egg entry appears under Breakfast", (await bfSection.getByText(/boiled egg/i).count()) >= 1);
await page.screenshot({ path: `${OUT}/3-home-after-breakfast.png` });

console.log("5. Usuals re-log + undo");
await page.goto(BASE + "/add", { waitUntil: "networkidle" });
const firstCard = page.locator("li.card").first();
const foodName = await firstCard.locator("p").first().textContent();
await firstCard.getByRole("button").last().click();
await page.waitForSelector("text=logged ✓", { timeout: 10000 });
check(`re-log toast for "${foodName?.trim()}"`, true);
await page.getByRole("button", { name: "Undo" }).click();
await page.waitForTimeout(1000);
check("undo removes toast", !(await page.getByText("logged ✓").isVisible().catch(() => false)));

console.log("6. Analytics");
await page.goto(BASE + "/analytics", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
check("calories chart", await page.getByText("Calories", { exact: false }).first().isVisible());
check("macro rhythm chart", await page.getByText("Macro rhythm").isVisible());
check("nutrition balance pies", await page.getByText("Nutrition balance").isVisible());
check("4-week trend", await page.getByText("4-week avg").isVisible());
check("week in review", await page.getByText("Week in review").isVisible());
check("protein hit stat", await page.getByText("Protein hit").isVisible());
await page.getByLabel("Previous day").click();
await page.waitForTimeout(600);
check("day stepper works", true);
await page.screenshot({ path: `${OUT}/4-analytics-top.png` });

console.log("7. Weight logging");
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/5-analytics-bottom.png` });
await page.getByRole("button", { name: "+ Log" }).click();
await page.waitForSelector("text=Log today's weight", { timeout: 8000 });
await page.locator("input[type=number]").last().fill("77.5");
await page.getByRole("button", { name: "Save weight" }).click();
await page.waitForSelector("text=Weight logged", { timeout: 10000 });
await page.waitForTimeout(1200);
check("weight card shows 77.5 kg", await page.getByText("77.5").first().isVisible());

console.log("8. Weight feeds TDEE (Settings)");
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
const weightField = page.locator('label:has-text("Weight") input').first();
check("settings weight synced to 77.5", (await weightField.inputValue()) === "77.5");

console.log("9. Settings persistence");
await page.locator('label:has-text("Height") input').first().fill("176");
await page.getByRole("button", { name: "Save profile" }).click();
await page.waitForSelector("text=Profile saved", { timeout: 10000 });
await page.reload({ waitUntil: "networkidle" });
check(
  "height persists after reload",
  (await page.locator('label:has-text("Height") input').first().inputValue()) === "176",
);

console.log("10. Sign out");
await page.getByRole("button", { name: "Sign out" }).click();
await page.waitForURL("**/login", { timeout: 15000 });
check("sign out returns to login", true);

await browser.close();
console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
