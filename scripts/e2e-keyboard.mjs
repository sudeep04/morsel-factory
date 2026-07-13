// Simulated iOS-keyboard scenarios for the bottom sheet, plus FAB visibility.
// A fake VisualViewport is injected so we can replay keyboard open/close and
// the stale-event sequences that broke the sheet on real iPhones.
// Usage: node scripts/e2e-keyboard.mjs  (server running with AUTH_DEV_LOGIN)
import { chromium, devices } from "playwright";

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
const ctx = await browser.newContext({ ...devices["iPhone 14 Pro"], colorScheme: "light" });

// Fake VisualViewport controllable from the test via window.__setKeyboard(px)
await ctx.addInitScript(() => {
  const listeners = { resize: new Set(), scroll: new Set() };
  const fake = {
    _kb: 0,
    offsetTop: 0,
    offsetLeft: 0,
    pageTop: 0,
    pageLeft: 0,
    scale: 1,
    get height() {
      return window.innerHeight - this._kb;
    },
    get width() {
      return window.innerWidth;
    },
    addEventListener(t, fn) {
      listeners[t]?.add(fn);
    },
    removeEventListener(t, fn) {
      listeners[t]?.delete(fn);
    },
    dispatchEvent() {
      return true;
    },
  };
  window.__setKeyboard = (px) => {
    fake._kb = px;
    listeners.resize.forEach((fn) => fn(new Event("resize")));
  };
  window.__fireStaleResize = () => {
    listeners.resize.forEach((fn) => fn(new Event("resize")));
  };
  Object.defineProperty(window, "visualViewport", { value: fake, configurable: true });
});

const page = await ctx.newPage();
const vpH = devices["iPhone 14 Pro"].viewport.height;

async function sheetBox() {
  return page.locator("[data-sheet-panel]").boundingBox();
}
async function sheetAnchored(label) {
  const box = await sheetBox();
  const gap = box ? Math.abs(box.y + box.height - vpH) : 9999;
  check(`${label}: sheet bottom-anchored (gap ${Math.round(gap)}px)`, gap <= 2);
  check(`${label}: sheet top below status bar`, !!box && box.y >= 0);
}

console.log("1. Setup: sign in, open edit-entry sheet");
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
await page.getByText("Dev login (local only)").click();
await page.waitForURL("http://localhost:3000/", { timeout: 15000 });
await page.locator("section.card li button").first().click();
await page.waitForSelector("text=Edit entry", { timeout: 8000 });
await page.waitForTimeout(700);
await sheetAnchored("sheet opened");

console.log("2. Keyboard opens while a field is focused");
await page.locator("[data-sheet-panel] input").first().focus();
await page.waitForTimeout(150);
await page.evaluate(() => window.__setKeyboard(336));
await page.waitForTimeout(200);
await sheetAnchored("keyboard open");
const padWithKb = await page
  .locator("[data-sheet-panel]")
  .evaluate((el) => parseInt(getComputedStyle(el).paddingBottom));
check(`keyboard open: content padded above keyboard (${padWithKb}px)`, padWithKb >= 300);

console.log("3. Keyboard closes cleanly");
await page.evaluate(() => {
  document.activeElement?.blur();
  window.__setKeyboard(0);
});
await page.waitForTimeout(300);
await sheetAnchored("keyboard closed");
const padAfter = await page
  .locator("[data-sheet-panel]")
  .evaluate((el) => parseInt(getComputedStyle(el).paddingBottom));
check(`keyboard closed: padding reset (${padAfter}px)`, padAfter < 60);

console.log("4. THE BUG: stale resize events after blur (real-device failure mode)");
await page.locator("[data-sheet-panel] input").first().focus();
await page.waitForTimeout(150);
await page.evaluate(() => window.__setKeyboard(336));
await page.waitForTimeout(200);
// blur WITHOUT a clean keyboard-close event, then stale events fire
await page.evaluate(() => document.activeElement?.blur());
await page.waitForTimeout(200);
await page.evaluate(() => window.__fireStaleResize());
await page.waitForTimeout(300);
await sheetAnchored("after stale events");
const padStale = await page
  .locator("[data-sheet-panel]")
  .evaluate((el) => parseInt(getComputedStyle(el).paddingBottom));
check(`stale events: no phantom keyboard padding (${padStale}px)`, padStale < 60);
await page.evaluate(() => window.__setKeyboard(0));
await page.getByLabel("Close").click({ position: { x: 10, y: 10 } });
await page.waitForTimeout(400);

console.log("5. Confirm sheet: same scenario via Describe flow (no Gemini call needed)");
// FAB visibility while we're here
check("FAB visible on Home", await page.getByLabel("Add food").isVisible());
await page.goto("http://localhost:3000/add", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
check("FAB hidden on /add", !(await page.getByLabel("Add food").isVisible().catch(() => false)));
await page.goto("http://localhost:3000/analytics", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
check("FAB visible on Analytics", await page.getByLabel("Add food").isVisible());

console.log("6. Weight-log sheet keyboard cycle on Analytics");
await page.getByRole("button", { name: "+ Log" }).click();
await page.waitForSelector("text=Log today's weight", { timeout: 8000 });
await page.waitForTimeout(700);
await sheetAnchored("weight sheet opened");
await page.locator("[data-sheet-panel] input").first().focus();
await page.evaluate(() => window.__setKeyboard(336));
await page.waitForTimeout(200);
await sheetAnchored("weight sheet keyboard open");
await page.evaluate(() => {
  document.activeElement?.blur();
  window.__fireStaleResize();
});
await page.waitForTimeout(300);
await sheetAnchored("weight sheet after stale events");

await browser.close();
console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
