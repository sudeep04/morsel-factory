// Dev-only: captures iPhone-viewport screenshots of every screen.
// Usage: node scripts/shots.mjs  (server must be running with AUTH_DEV_LOGIN)
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const OUT = "/tmp/morsel-shots";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  ...devices["iPhone 14 Pro"],
  colorScheme: "dark",
});
const page = await context.newPage();

// Login page (logged out)
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/0-login.png` });

// Dev login
await page.getByText("Dev login (local only)").click();
await page.waitForURL("http://localhost:3000/", { timeout: 15000 });
await page.waitForTimeout(1600); // ring + count-up animation
await page.screenshot({ path: `${OUT}/1-home.png` });

// Add — Usuals
await page.goto("http://localhost:3000/add", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/2-add-usuals.png` });

// Add — Describe with Gemini result sheet
await page.getByRole("button", { name: "Describe" }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/3-add-describe.png` });
await page.getByPlaceholder("What did you eat?").fill("chicken 200gm and a bowl of rice");
await page.getByLabel("Analyze").click();
await page.waitForSelector("text=Look right?", { timeout: 45000 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/4-confirm-sheet.png` });
// Log it and land on home
await page.getByRole("button", { name: /^Log / }).click();
await page.waitForURL("http://localhost:3000/", { timeout: 15000 });
await page.waitForTimeout(1600);
await page.screenshot({ path: `${OUT}/5-home-after-log.png` });

// Photo tab
await page.goto("http://localhost:3000/add", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Photo" }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/6-add-photo.png` });

// Analytics (this week + last week)
await page.goto("http://localhost:3000/analytics", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/7-analytics.png` });
await page.goto("http://localhost:3000/analytics?w=-1", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/8-analytics-lastweek.png` });

// Settings
await page.goto("http://localhost:3000/settings", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/9-settings.png` });

await browser.close();
console.log("screenshots in", OUT);
