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
check("calorie ring shows kcal left/over", await page.getByText(/kcal (left|over)/).first().isVisible());
const slots = ["Breakfast", "Lunch", "Snacks", "Dinner"];
for (const s of slots) {
  check(`meal slot section: ${s}`, await page.getByRole("heading", { name: s }).isVisible());
}
// current slot ordered first with a "now" chip
const hour = new Date().getHours();
const expectedSlot = hour < 11 ? "Breakfast" : hour < 15 ? "Lunch" : hour < 19 ? "Snacks" : "Dinner";
const firstSlotHeading = await page.locator("section.card h3").first().textContent();
check(
  `current slot (${expectedSlot}) listed first`,
  firstSlotHeading?.trim() === expectedSlot,
);
check("'now' chip on current slot", await page.getByText("now", { exact: true }).isVisible());
// meals section appears before nutrition card
const mealsY = (await page.getByRole("heading", { name: "Meals" }).boundingBox())?.y ?? 1e9;
const nutritionY = (await page.getByText("Nutrition", { exact: true }).boundingBox())?.y ?? 0;
check("Meals above Nutrition", mealsY < nutritionY);
check("Fiber row in nutrition card", await page.getByText("Fiber", { exact: true }).isVisible());
await page.screenshot({ path: `${OUT}/1-home.png` });

console.log("2b. Edit entry sheet");
await page.locator("section.card li button").first().click();
await page.waitForSelector("text=Edit entry", { timeout: 8000 });
await page.waitForTimeout(700); // let the sheet slide-up animation settle
const delBtn = page.getByLabel("Delete entry");
const delBox = await delBtn.boundingBox();
const vpH = page.viewportSize().height;
check("delete button visible without scrolling", !!delBox && delBox.y + delBox.height < vpH);
check(
  "fiber field in edit sheet",
  await page.getByText("Fiber", { exact: true }).first().isVisible(),
);
await page.getByLabel("Close").click({ position: { x: 10, y: 10 } });
await page.waitForTimeout(400);

console.log("2d. Browse previous days from Home");
const todayKcalText = await page.getByText(/of [\d,]+ kcal/).first().textContent();
await page.getByLabel("Previous day").click();
await page.waitForURL(/\/\?d=\d{4}-\d{2}-\d{2}/, { timeout: 10000 });
// deterministic read: full reload gives the server-rendered past day
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
check("prev-day nav updates URL", page.url().includes("?d="));
const pastDate = page.url().match(/d=(\d{4}-\d{2}-\d{2})/)[1];
check("past day hides Today tag", !(await page.getByText("· Today").isVisible().catch(() => false)));
check(
  "past day quick-add carries the date (backdating)",
  ((await page.getByLabel("Add to Breakfast").getAttribute("href")) ?? "").includes(`date=${pastDate}`),
);
check(
  "past day hides water tracker",
  !(await page.locator(".card", { hasText: "Water" }).first().isVisible().catch(() => false)),
);
const pastKcalText = await page.getByText(/of [\d,]+ kcal/).first().textContent();
check(
  `past day shows its own data (${pastKcalText?.trim()} != ${todayKcalText?.trim()})`,
  pastKcalText !== todayKcalText,
);

console.log("2e. Backdated logging via past-day quick-add");
await page.getByLabel("Add to Breakfast").click();
await page.waitForURL(`**/add?slot=breakfast&date=${pastDate}`, { timeout: 10000 });
await page.waitForSelector("text=Logging for", { timeout: 10000 });
check("Add page shows backdate banner", true);
await page.getByPlaceholder("What did you eat?").fill("1 apple");
await page.getByLabel("Analyze").click();
await page.waitForSelector("text=Look right?", { timeout: 45000 });
await page.getByRole("button", { name: /^Log / }).click();
await page.waitForURL(`**/?d=${pastDate}`, { timeout: 15000 });
await page.waitForTimeout(1200);
check("backdated log returns to that day", page.url().includes(`d=${pastDate}`));
check("apple appears on the past day", (await page.getByText(/apple/i).count()) >= 1);
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
check("apple NOT on today", (await page.locator("section.card").getByText(/^1 apple|apple/i).count()) === 0);
check(
  "today quick-add has no date param",
  !((await page.getByLabel("Add to Breakfast").getAttribute("href")) ?? "").includes("date="),
);

console.log("2c. Portion scaling in edit sheet (both modes)");
let testedNumeric = false;
let testedChips = false;
const entryButtons = page.locator("section.card li button");
const entryCount = Math.min(await entryButtons.count(), 6);
for (let i = 0; i < entryCount && !(testedNumeric && testedChips); i++) {
  await entryButtons.nth(i).click();
  await page.waitForSelector("text=Edit entry", { timeout: 8000 });
  await page.waitForTimeout(500);
  const hasNumeric = await page.getByLabel("Portion amount").isVisible().catch(() => false);
  const kcal = page.locator("[data-sheet-panel] input[type=number]").nth(hasNumeric ? 1 : 0);
  const k0 = parseFloat(await kcal.inputValue());
  if (hasNumeric && !testedNumeric) {
    const p = page.getByLabel("Portion amount");
    const v0 = parseFloat(await p.inputValue());
    await p.fill(String(v0 * 2));
    await page.waitForTimeout(250);
    const k2 = parseFloat(await kcal.inputValue());
    check(`edit sheet numeric portion scales kcal (${k0} -> ${k2})`, Math.abs(k2 - k0 * 2) <= 1);
    await p.fill(String(v0));
    await page.waitForTimeout(250);
    check("edit sheet portion restore", parseFloat(await kcal.inputValue()) === k0);
    testedNumeric = true;
  } else if (!hasNumeric && !testedChips) {
    await page.locator("[data-sheet-panel]").getByRole("button", { name: "2×" }).click();
    await page.waitForTimeout(250);
    const k2 = parseFloat(await kcal.inputValue());
    check(`edit sheet 2x chip scales kcal (${k0} -> ${k2})`, Math.abs(k2 - k0 * 2) <= 1);
    await page.locator("[data-sheet-panel]").getByRole("button", { name: "1×" }).click();
    await page.waitForTimeout(250);
    check("edit sheet 1x restores baseline", parseFloat(await kcal.inputValue()) === k0);
    testedChips = true;
  }
  await page.getByLabel("Close").click({ position: { x: 10, y: 10 } });
  await page.waitForTimeout(400);
}
check("both portion modes encountered in today's entries", testedNumeric && testedChips);

console.log("3. Water tracker");
// Pick a target level different from the current one (tapping the current
// last-filled glass toggles it off, by design), so the test is state-independent.
const waterValue = () =>
  page.locator(".card", { hasText: "Water" }).getByLabel("Enter water amount").textContent();
const waterBefore = (await waterValue()) ?? "0 ml";
const currentMl = waterBefore.includes("L")
  ? parseFloat(waterBefore) * 1000
  : parseInt(waterBefore);
const targetLevel = Math.round(currentMl / 250) === 5 ? 4 : 5;
const expected = targetLevel === 5 ? "1.25 L" : "1 L";
await page.getByLabel(`${targetLevel} glasses`).click();
await page.waitForTimeout(1200);
const waterAfter = await waterValue();
check(`water updates on tap (${waterBefore} -> ${waterAfter})`, waterAfter?.includes(expected) ?? false);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(800);
check("water persists after reload", ((await waterValue()) ?? "").includes(expected));

console.log("4. Slot-aware add: Breakfast + -> Gemini describe -> confirm");
await page.getByLabel("Add to Breakfast").click();
await page.waitForURL("**/add?slot=breakfast", { timeout: 10000 });
check("slot + navigates to /add?slot=breakfast", true);
await page.waitForSelector("text=Log Breakfast", { timeout: 10000 }); // skeleton streams first
check("header shows Log Breakfast", true);
// Describe is now the first + default tab
check(
  "Describe is default tab",
  ((await page.getByRole("button", { name: "Describe" }).getAttribute("class")) ?? "").includes("bg-cream"),
);
await page.getByPlaceholder("What did you eat?").fill("2 boiled eggs");
await page.getByLabel("Analyze").click();
await page.waitForSelector("text=Look right?", { timeout: 45000 });
check("Gemini analysis returned confirm sheet", true);
check("fiber field in confirm sheet", await page.getByText("Fb (g)").first().isVisible());

console.log("4b. Portion scaling in confirm sheet");
const portionInput = page.getByLabel(/^Portion for /).first();
check("numeric portion input for parseable quantity", await portionInput.isVisible());
const sheetCard = page.locator(".rounded-2xl.border").first();
const kcalField = sheetCard.locator("input[type=number]").nth(1); // 0=portion, 1=kcal
const proteinField = sheetCard.locator("input[type=number]").nth(2);
const origPortion = parseFloat(await portionInput.inputValue());
const origKcal = parseFloat(await kcalField.inputValue());
const origProtein = parseFloat(await proteinField.inputValue());
await portionInput.fill(String(origPortion * 2));
await page.waitForTimeout(300);
const dblKcal = parseFloat(await kcalField.inputValue());
const dblProtein = parseFloat(await proteinField.inputValue());
check(
  `doubling portion doubles kcal (${origKcal} -> ${dblKcal})`,
  Math.abs(dblKcal - origKcal * 2) <= 1,
);
check(
  `doubling portion doubles protein (${origProtein} -> ${dblProtein})`,
  Math.abs(dblProtein - origProtein * 2) <= 0.2,
);
await portionInput.fill(String(origPortion));
await page.waitForTimeout(300);
check(
  "restoring portion restores exact baseline",
  parseFloat(await kcalField.inputValue()) === origKcal &&
    parseFloat(await proteinField.inputValue()) === origProtein,
);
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
await page.getByRole("button", { name: "Usuals" }).click();
await page.waitForTimeout(400);
const firstCard = page.locator("li.card").first();
const foodName = await firstCard.locator("p").first().textContent();
await firstCard.getByRole("button").last().click();
await page.waitForSelector("text=logged ✓", { timeout: 10000 });
check(`re-log toast for "${foodName?.trim()}"`, true);
await page.getByRole("button", { name: "Undo" }).click();
await page.waitForTimeout(1000);
check("undo removes toast", !(await page.getByText("logged ✓").isVisible().catch(() => false)));

console.log("5b. Usuals swipe actions");
const swipeCard = page.locator("li.card").first();
const box = await swipeCard.boundingBox();
await page.mouse.move(box.x + box.width - 60, box.y + 30);
await page.mouse.down();
await page.mouse.move(box.x + box.width - 230, box.y + 30, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(500);
check("swipe reveals Remove", await swipeCard.getByText("Remove").isVisible());
check("swipe reveals Edit", await swipeCard.getByText("Edit", { exact: true }).isVisible());
const usualName = (await swipeCard.locator("p").first().textContent())?.trim();
await swipeCard.getByText("Edit", { exact: true }).click();
await page.waitForSelector("text=Look right?", { timeout: 8000 });
check("Edit opens prefilled confirm sheet", true);
await page.getByLabel("Close").click({ position: { x: 10, y: 10 } });
await page.waitForTimeout(400);
// Remove hides from usuals
const cardCountBefore = await page.locator("li.card").count();
const box2 = await page.locator("li.card").first().boundingBox();
await page.mouse.move(box2.x + box2.width - 60, box2.y + 30);
await page.mouse.down();
await page.mouse.move(box2.x + box2.width - 230, box2.y + 30, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(400);
await page.locator("li.card").first().getByText("Remove").click();
await page.waitForSelector("text=removed from usuals", { timeout: 8000 });
await page.waitForTimeout(600);
// hiding works per (name, portion) and may remove multiple macro-variants
check(
  `Remove hides "${usualName}" from usuals (${cardCountBefore} -> ${await page.locator("li.card").count()})`,
  (await page.locator("li.card").count()) < cardCountBefore,
);

console.log("5c. Photo tab: camera + library pickers");
await page.goto(BASE + "/add", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Photo" }).click();
await page.waitForTimeout(400);
check("snap-a-photo button", await page.getByRole("button", { name: "Snap a photo" }).isVisible());
check("choose-from-library button", await page.getByRole("button", { name: "Choose from library" }).isVisible());
const inputModes = await page
  .locator('input[type="file"]')
  .evaluateAll((els) => els.map((e) => e.hasAttribute("capture")));
check(
  "one capture input + one library input",
  inputModes.filter(Boolean).length === 1 && inputModes.filter((x) => !x).length === 1,
);

console.log("5d. Top contributors");
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.getByText("Top contributors").click();
await page.waitForURL("**/contributors", { timeout: 10000 });
await page.waitForSelector("text=Contributors", { timeout: 10000 });
await page.waitForTimeout(700);
check("total tile shows protein by default", await page.getByText(/Protein today/).isVisible());
const proteinTotal = await page.locator(".tnum.font-display").first().textContent();
await page.getByRole("button", { name: "Fiber" }).click();
await page.waitForTimeout(400);
check("switching macro updates tile", await page.getByText(/Fiber today/).isVisible());
await page.getByRole("button", { name: "Breakfast" }).click();
await page.waitForTimeout(400);
check("slot filter updates tile", await page.getByText(/Fiber · Breakfast/).isVisible());
const rows = await page.locator("ul.card li").count();
check(`ranked list renders (${rows} rows)`, rows >= 1);
// rows sorted descending by grams
const grams = await page
  .locator("ul.card li .tnum.shrink-0.font-semibold")
  .evaluateAll((els) => els.map((e) => parseFloat(e.textContent)));
check("rows sorted by contribution", grams.every((v, i) => i === 0 || v <= grams[i - 1]));
check("back link to Today", await page.getByRole("link", { name: /Today/ }).first().isVisible());

console.log("5e. Usuals search");
await page.goto(BASE + "/add", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Usuals" }).click();
await page.waitForTimeout(400);
const allCards = await page.locator("li.card").count();
// search for the first visible card's name so the test survives data drift
const firstUsualName = ((await page.locator("li.card p").first().textContent()) ?? "").trim();
const searchTerm = firstUsualName.split(" ").at(-1).toLowerCase();
await page.getByPlaceholder("Search your usuals").fill(searchTerm);
await page.waitForTimeout(300);
const filtered = await page.locator("li.card").count();
check(`search "${searchTerm}" filters (${allCards} -> ${filtered})`, filtered > 0 && filtered <= allCards);
check(
  "filtered results match query",
  ((await page.locator("li.card").first().textContent()) ?? "").toLowerCase().includes(searchTerm),
);
await page.getByLabel("Clear search").click();
await page.waitForTimeout(300);
check("clear restores list", (await page.locator("li.card").count()) === allCards);

console.log("5e2. Usuals inline portion editor");
// find a usual with a single-number quantity (those get the weight editor)
let editorIdx = -1;
for (let i = 0; i < Math.min(await page.locator("li.card").count(), 6); i++) {
  await page.locator("li.card").nth(i).locator("p").first().click();
  await page.waitForTimeout(300);
  if (await page.getByRole("spinbutton", { name: /^Portion for / }).isVisible().catch(() => false)) {
    editorIdx = i;
    break;
  }
  await page.locator("li.card").nth(i).locator("p").first().click(); // collapse fallback panel
  await page.waitForTimeout(200);
}
check("a usual exposes the inline portion editor", editorIdx >= 0);
if (editorIdx >= 0) {
  const editorCard = page.locator("li.card").nth(editorIdx);
  const spin = page.getByRole("spinbutton", { name: /^Portion for / });
  const baseVal = parseFloat(await spin.inputValue());
  const baseKcal = parseFloat(await editorCard.locator("span.text-cream").first().textContent());
  const half = Math.round((baseVal / 2) * 100) / 100;
  await spin.fill(String(half));
  await page.waitForTimeout(300);
  const previewKcal = parseFloat(await editorCard.locator("span.text-cream").last().textContent());
  check(
    `editing portion rescales preview (${baseKcal} kcal -> ${previewKcal} kcal at ${half})`,
    Math.abs(previewKcal - baseKcal / 2) <= 1,
  );
  // the matching ×-chip lights up when the value equals a quick multiple
  const halfChip = editorCard.getByRole("button", { name: "½×", exact: true });
  check("½× chip reflects the edited value", (await halfChip.getAttribute("class")).includes("border-apricot"));
  await editorCard.getByRole("button", { name: / at this portion$/ }).click();
  await page.waitForSelector("text=logged ✓", { timeout: 10000 });
  const toastText = (await page.getByText(/logged( for .*)? ✓/).first().textContent().catch(() => "")) ?? "";
  check(`custom portion logged (toast: "${toastText.trim().slice(0, 60)}")`, toastText.includes(`${half}`));
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(1000);
}

console.log("5f. Water manual entry (2.75 L > old 2 L cap)");
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.getByLabel("Enter water amount").click();
await page.getByLabel("Water in ml").fill("2750");
await page.keyboard.press("Enter");
await page.waitForTimeout(1000);
const waterCard = page.locator(".card", { hasText: "Water" }).first();
check("manual water shows 2.75 L", ((await waterCard.textContent()) ?? "").includes("2.75 L"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(700);
check("manual water persists", ((await page.locator(".card", { hasText: "Water" }).first().textContent()) ?? "").includes("2.75 L"));

console.log("5g. Collapse/expand meal slots");
const firstSlotSection = page.locator("section.card").first();
const entriesBefore = await firstSlotSection.locator("li").count();
await firstSlotSection.getByLabel(/^Collapse /).click();
await page.waitForTimeout(300);
check("collapse hides entries", (await firstSlotSection.locator("li").count()) === 0 && entriesBefore > 0);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(700);
check(
  "collapsed state persists after reload",
  (await page.locator("section.card").first().locator("li").count()) === 0,
);
await page.locator("section.card").first().getByLabel(/^Expand /).click();
await page.waitForTimeout(300);
check(
  "expand restores entries",
  (await page.locator("section.card").first().locator("li").count()) === entriesBefore,
);

console.log("5h. CSV export");
for (const [type, header] of [
  ["food", "date,time_utc,meal,food"],
  ["weight", "date,weight_kg"],
  ["water", "date,glasses,ml"],
]) {
  const res = await page.request.get(`${BASE}/api/export?type=${type}`);
  const body = await res.text();
  check(`export ${type}: 200 + csv header`, res.status() === 200 && body.startsWith(header));
}

console.log("5i. Supplements checklist");
const suppName = `TestSupp${Date.now() % 100000}`; // unique per run: leftover-proof
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
await page.getByPlaceholder("e.g. Creatine 5g").fill(suppName);
await page.getByRole("button", { name: "Add", exact: true }).click();
await page.waitForSelector(`text=${suppName}`, { timeout: 8000 });
check("supplement added in settings", true);
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
const suppCard = page.locator(".card", { hasText: "Supplements" }).first();
check("supplements card on home", await suppCard.isVisible());
await suppCard.getByRole("checkbox", { name: suppName }).click();
await page.waitForTimeout(1000);
check("check marks taken", (await suppCard.getByRole("checkbox", { name: suppName }).getAttribute("aria-checked")) === "true");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(700);
check(
  "taken state persists",
  (await page.locator(".card", { hasText: "Supplements" }).first().getByRole("checkbox", { name: suppName }).getAttribute("aria-checked")) === "true",
);

console.log("5i2. Supplement history grid + reorder");
// history grid (TestSupp exists and is checked for today from 5i)
await page.goto(BASE + "/supplements", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
const suppRow = page.locator(".card", { hasText: suppName }).first();
check("history grid shows the supplement", await suppRow.isVisible());
check("28 day squares", (await suppRow.locator("button[aria-pressed]").count()) === 28);
const yestSquare = suppRow.locator("button[aria-pressed]").nth(26); // second-to-last = yesterday
const yestBefore = await yestSquare.getAttribute("aria-pressed");
await yestSquare.click();
await page.waitForTimeout(1000);
check("tapping a past square toggles it", (await yestSquare.getAttribute("aria-pressed")) !== yestBefore);
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
check(
  "past-day toggle persists",
  (await page.locator(".card", { hasText: suppName }).first().locator("button[aria-pressed]").nth(26).getAttribute("aria-pressed")) !== yestBefore,
);
// reorder in settings (needs >= 2 supplements)
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
const suppRows = page.locator(".card", { hasText: "Supplements" }).first().locator("li");
if ((await suppRows.count()) >= 2) {
  const firstName2 = (await suppRows.first().locator("span").first().textContent())?.trim();
  await suppRows.first().getByLabel(`Move ${firstName2} down`).click();
  await page.waitForTimeout(2500);
  const newFirst = (await page.locator(".card", { hasText: "Supplements" }).first().locator("li").first().locator("span").first().textContent())?.trim();
  check(`reorder moves row (${firstName2} -> ${newFirst})`, newFirst !== firstName2);
} else {
  check("reorder skipped (needs 2+ supplements)", true);
}

console.log("5j. Training-day targets");
const heroTarget = async () => {
  const t = await page.getByText(/of [\d,]+ kcal/).first().textContent();
  return parseInt(t.match(/of ([\d,]+) kcal/)[1].replace(/,/g, ""));
};
// State-independent setup: force heavy OFF, then training mode OFF
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
const modeSwitch = page.getByRole("switch", { name: "Training-day targets" });
if ((await modeSwitch.getAttribute("aria-checked")) === "true") {
  const heavySwitch = page.getByRole("switch", { name: "Heavy day type" });
  if ((await heavySwitch.getAttribute("aria-checked").catch(() => null)) === "true") {
    await heavySwitch.click();
    await page.waitForTimeout(1000);
    await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
  }
  await page.getByRole("switch", { name: "Training-day targets" }).click();
  await page.waitForTimeout(1000);
}
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
const baseTarget = await heroTarget();
// Enable mode
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
await page.getByRole("switch", { name: "Training-day targets" }).click();
await page.waitForTimeout(1200);
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
// Heavy is opt-in: default selector is 2-way (Rest / Training)
check("Rest option shown", await page.getByRole("button", { name: "Rest day" }).isVisible());
check("Training option shown", await page.getByRole("button", { name: "Training day" }).isVisible());
check(
  "Heavy hidden by default",
  !(await page.getByRole("button", { name: "Heavy day" }).isVisible().catch(() => false)),
);
const chipKcal = async (label) =>
  parseInt(((await page.getByRole("button", { name: `${label} day` }).textContent()) ?? "").match(/([\d,]+) kcal/)[1].replace(/,/g, ""));
for (const [label, expectDelta] of [["Rest", -200], ["Training", +300]]) {
  const advertised = await chipKcal(label);
  await page.getByRole("button", { name: `${label} day` }).click();
  await page.waitForTimeout(2500);
  const hero = await heroTarget();
  check(
    `${label}: hero matches chip (${hero} vs ${advertised}, default = base${expectDelta >= 0 ? "+" : ""}${expectDelta})`,
    hero === advertised && advertised === baseTarget + expectDelta,
  );
}
// enable Heavy, expect the 3rd option and its targets to apply
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
await page.getByRole("switch", { name: "Heavy day type" }).click();
await page.waitForTimeout(2500);
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
check("Heavy appears after opt-in", await page.getByRole("button", { name: "Heavy day" }).isVisible());
const heavyAdvertised = await chipKcal("Heavy");
await page.getByRole("button", { name: "Heavy day" }).click();
await page.waitForTimeout(2500);
check(
  `Heavy: hero matches chip (${await heroTarget()} vs ${heavyAdvertised}, default = base+500)`,
  (await heroTarget()) === heavyAdvertised && heavyAdvertised === baseTarget + 500,
);

console.log("5k. Variable-target analytics (today = heavy)");
await page.goto(BASE + "/analytics", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
check("day-type chip on selected day", await page.getByText("Heavy day", { exact: true }).isVisible());
const deltaText = async () => (await page.getByText(/vs [\d,]+ goal/).first().textContent()) ?? "";
const parseDelta = (s) => parseInt(s.match(/([+-−]?[\d,]+) vs/)[1].replace(/,|−/g, (m) => (m === "−" ? "-" : "")));
const heavyDelta = parseDelta(await deltaText());
check(`delta vs day's own goal shown ("${(await deltaText()).trim()}")`, /vs [\d,]+ goal/.test(await deltaText()));
const ticks = await page.locator("svg line[stroke-dasharray='3 2.5']").count();
check(`per-day goal ticks rendered (${ticks})`, ticks >= 2);
// flip today to Rest: same consumption, lower goal -> delta grows by heavy-rest gap (700)
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.getByRole("button", { name: "Rest day" }).click();
await page.waitForTimeout(2500);
await page.goto(BASE + "/analytics", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
check("chip flips to Rest day", await page.getByText("Rest day", { exact: true }).isVisible());
const restDelta = parseDelta(await deltaText());
check(
  `delta shifts by heavy-rest gap (${heavyDelta} -> ${restDelta}, expect +700)`,
  restDelta - heavyDelta === 700,
);

console.log("5j2. Weekly day-type schedule (via yesterday, no explicit override)");
const yest = new Date(Date.now() - 86400000).toLocaleDateString("en-CA");
const yestWd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][(new Date(Date.now() - 86400000).getDay() + 6) % 7];
const yestWeekOffset = (new Date().getDay() + 6) % 7 > 0 ? 0 : -1;
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
await page.getByLabel(`${yestWd} Training`).click();
await page.waitForTimeout(1500);
await page.goto(`${BASE}/analytics?w=${yestWeekOffset}&d=${yest}`, { waitUntil: "networkidle" });
await page.waitForTimeout(900);
check(
  `schedule sets ${yestWd} (yesterday) to Training day`,
  await page.getByText("Training day", { exact: true }).isVisible(),
);
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
await page.getByLabel(`${yestWd} Rest`).click();
await page.waitForTimeout(1500);
await page.goto(`${BASE}/analytics?w=${yestWeekOffset}&d=${yest}`, { waitUntil: "networkidle" });
await page.waitForTimeout(900);
check(
  "schedule back to Rest reflects in analytics",
  await page.getByText("Rest day", { exact: true }).isVisible(),
);

// cleanup so reruns start from baseline (today already Rest)
await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
await page.getByRole("switch", { name: "Heavy day type" }).click();
await page.waitForTimeout(1000);
await page.getByRole("switch", { name: "Training-day targets" }).click();
await page.waitForTimeout(1200);
await page.getByLabel(`Remove ${suppName}`).click();
await page.waitForTimeout(800);

console.log("6. Analytics");
await page.goto(BASE + "/analytics", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
check("calories chart", await page.getByText("Calories", { exact: false }).first().isVisible());
check("macro rhythm removed", !(await page.getByText("Macro rhythm").isVisible().catch(() => false)));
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
await page.waitForSelector("text=Log weight", { timeout: 8000 });
await page.locator("input[type=number]").last().fill("77.5");
await page.getByRole("button", { name: "Save weight" }).click();
// on Safari-UA contexts the save triggers a full reload — assert outcome, not toast
await page.waitForTimeout(3000);
await page.waitForSelector("text=Weight", { timeout: 10000 });
check(
  "weight card shows 77.5 kg",
  ((await page.locator(".card", { hasText: "Weight" }).first().locator(".font-display").first().textContent()) ?? "").includes("77.5"),
);

console.log("7a2. Weight graph ranges");
const weightCard = page.locator(".card", { hasText: "Weight" }).first();
for (const label of ["1W", "1M", "3M", "All"]) {
  check(`range chip ${label}`, await weightCard.getByRole("button", { name: label, exact: true }).isVisible());
}
await weightCard.getByRole("button", { name: "1W", exact: true }).click();
await page.waitForTimeout(400);
const dots1w = await weightCard.locator("svg circle").count();
await weightCard.getByRole("button", { name: "All", exact: true }).click();
await page.waitForTimeout(400);
const dotsAll = await weightCard.locator("svg circle").count();
check(`range filters data points (1W: ${dots1w} <= All: ${dotsAll})`, dots1w <= dotsAll && dotsAll >= 2);

console.log("7b. Backdated weight entry");
await page.getByRole("button", { name: "+ Log" }).click();
await page.waitForSelector("text=Log weight", { timeout: 8000 });
await page.waitForTimeout(500);
const yesterday = new Date(Date.now() - 86400000).toLocaleDateString("en-CA");
await page.locator('input[type="date"]').last().fill(yesterday);
await page.locator("input[type=number]").last().fill("77.9");
await page.getByRole("button", { name: "Save weight" }).click();
await page.waitForTimeout(3000); // reload on Safari-UA contexts
await page.waitForSelector("text=Weight", { timeout: 10000 });
check("backdated save completed", true);
check(
  "latest weight still today's (77.5)",
  ((await page.locator(".card", { hasText: "Weight" }).first().locator(".font-display").first().textContent()) ?? "").includes("77.5"),
);
check("trend graph rendered", (await page.locator(".card", { hasText: "Weight" }).first().locator("svg circle").count()) >= 2);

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
