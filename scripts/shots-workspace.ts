/**
 * Screenshot pass for the lab workspace.
 *
 *   npm start                       # in another terminal
 *   npm run shots:workspace -- step-1
 *
 * Writes docs/evidence/screenshots/<phase>/<screen>-<theme>-<width>.png
 * Widths: 1280, 1920, 390. Themes: dark, light.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://127.0.0.1:3737";
const PHASE = process.argv[2] ?? "workspace";
const LAB = process.env.SCREENSHOT_LAB ?? "lab_a549afc0";
const OUT_DIR = path.join("docs", "evidence", "screenshots", PHASE);

const VIEWPORTS = [1280, 1920, 390];
const THEMES = ["dark", "light"] as const;

const SCREENS: Array<{ name: string; route: string }> = [
  { name: "new-lab", route: "/app" },
  { name: "overview", route: `/app/labs/${LAB}/overview` },
  { name: "topology", route: `/app/labs/${LAB}/topology` },
  { name: "configuration", route: `/app/labs/${LAB}/configuration` },
  { name: "tests", route: `/app/labs/${LAB}/tests` },
  { name: "report", route: `/app/labs/${LAB}/report` },
];

const SETTLE_CSS = `
*, *::before, *::after { animation: none !important; transition: none !important; }
html { scroll-behavior: auto !important; }
.react-flow__attribution { display: none !important; }
`;

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(() => document.fonts?.ready).catch(() => undefined);
  await page.addStyleTag({ content: SETTLE_CSS }).catch(() => undefined);
  await page.waitForTimeout(350);
}

async function login(context: BrowserContext): Promise<boolean> {
  const username = process.env.APP_USERNAME ?? "admin";
  const password = process.env.APP_PASSWORD ?? "netai123";
  const response = await context.request.post(`${BASE}/api/auth/login`, {
    data: { username, password },
  });
  return response.ok();
}

async function setTheme(page: Page, theme: string): Promise<void> {
  await page.addInitScript((value) => {
    try {
      localStorage.setItem("packetpilot-theme", value);
    } catch {
      // ignore
    }
  }, theme);
  await page.evaluate((value) => {
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem("packetpilot-theme", value);
    } catch {
      // ignore
    }
  }, theme);
}

async function capture(page: Page, name: string, width: number, theme: string): Promise<void> {
  await page.setViewportSize({ width, height: width >= 1600 ? 1080 : width <= 430 ? 844 : 900 });
  await settle(page);
  const file = path.join(OUT_DIR, `${name}-${theme}-${width}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log(`  ${file}`);
}

async function main(): Promise<void> {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser: Browser = await chromium.launch();

  for (const theme of THEMES) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    if (!(await login(context))) {
      console.error("login failed — set APP_PASSWORD");
      await browser.close();
      process.exitCode = 1;
      return;
    }
    const page = await context.newPage();
    await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => localStorage.removeItem("packetpilot-context"));

    for (const screen of SCREENS) {
      await page.goto(`${BASE}${screen.route}`, { waitUntil: "domcontentloaded" });
      await setTheme(page, theme);
      await page.reload({ waitUntil: "domcontentloaded" });
      for (const width of VIEWPORTS) {
        await capture(page, screen.name, width, theme);
      }
    }

    // The three menus, once at the desktop width.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${BASE}/app/labs/${LAB}/overview`, { waitUntil: "domcontentloaded" });
    await setTheme(page, theme);
    await settle(page);

    const connection = page.locator(".ws-topbar .ws-chip").first();
    if (await connection.count()) {
      await connection.click();
      await settle(page);
      await capture(page, "connection-popover", 1280, theme);
      await page.keyboard.press("Escape");
    }

    const exportButton = page.getByRole("button", { name: /^export/i }).first();
    if (await exportButton.count()) {
      await exportButton.click();
      await settle(page);
      await capture(page, "export-menu", 1280, theme);
      await page.keyboard.press("Escape");
    }

    const labMenu = page.locator(".ws-lab-row[data-active='true'] button[aria-label]").first();
    if (await labMenu.count()) {
      await labMenu.click();
      await settle(page);
      await capture(page, "lab-menu", 1280, theme);
      await page.keyboard.press("Escape");
    }

    // Open the Lab Context panel from the top bar, then close it again.
    const contextToggle = page.getByRole("button", { name: /show lab context/i }).first();
    if (await contextToggle.count()) {
      await contextToggle.click();
      await settle(page);
      await capture(page, "context-open", 1280, theme);
      await capture(page, "context-open", 1920, theme);
      await capture(page, "context-open", 390, theme);
      await page.setViewportSize({ width: 1280, height: 900 });
      const contextClose = page.getByRole("button", { name: /hide lab context/i }).first();
      if (await contextClose.count()) await contextClose.click();
      await settle(page);
    }

    // Collapse the sidebar, then reopen it with the same control.
    const railToggle = page.locator(".ws-brand .ws-icon-btn").first();
    if (await railToggle.count()) {
      await railToggle.click();
      await settle(page);
      await capture(page, "sidebar-collapsed", 1280, theme);
      await railToggle.click();
      await settle(page);
      await capture(page, "sidebar-expanded", 1280, theme);
    }

    await context.close();
  }

  await browser.close();
  console.log("screenshots complete");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
