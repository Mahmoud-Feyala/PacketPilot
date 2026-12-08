/**
 * Deterministic screenshot pass used as before/after evidence.
 *
 *   npm run dev            # in another terminal
 *   npm run shots -- before
 *   npm run shots -- after
 *
 * Writes to docs/evidence/screenshots/<phase>/<page>-<theme>-<width>.png
 *
 * Auth: reads APP_USERNAME / APP_PASSWORD (falls back to the documented local
 * development credentials, which the README owns). The login page itself is
 * captured before the session cookie exists.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const BASE = process.env.SCREENSHOT_BASE_URL ?? "http://127.0.0.1:3737";
const PHASE = process.argv[2] ?? "current";
const OUT_DIR = path.join("docs", "evidence", "screenshots", PHASE);

const VIEWPORTS = [
  { width: 1280, height: 900 },
  { width: 1920, height: 1080 },
];
const THEMES = ["dark", "light"] as const;

const PAGES: Array<{ name: string; route: string; auth: boolean }> = [
  { name: "landing", route: "/", auth: false },
  { name: "about", route: "/about", auth: false },
  { name: "how-it-works", route: "/how-it-works", auth: false },
  { name: "login", route: "/login", auth: false },
  { name: "workspace", route: "/app", auth: true },
];

const SETTLE_CSS = `
*, *::before, *::after { animation: none !important; transition: none !important; }
html { scroll-behavior: auto !important; }
/* Scroll-reveal wrappers must never hide content in a full-page capture. */
.scroll-reveal-enabled [data-scroll-reveal]:not(.is-visible) {
  opacity: 1 !important;
  transform: none !important;
}
`;

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(() => document.fonts?.ready).catch(() => undefined);
  await page.addStyleTag({ content: SETTLE_CSS }).catch(() => undefined);
  await page.waitForTimeout(250);
}

async function login(context: BrowserContext): Promise<boolean> {
  const username = process.env.APP_USERNAME ?? "admin";
  const password = process.env.APP_PASSWORD ?? "netai123";
  const response = await context.request.post(`${BASE}/api/auth/login`, {
    data: { username, password },
  });
  return response.ok();
}

async function capture(page: Page, name: string, width: number, theme: string) {
  await page.setViewportSize({ width, height: width >= 1600 ? 1080 : 900 });
  await settle(page);
  const file = path.join(OUT_DIR, `${name}-${theme}-${width}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log(`  ${file}`);
}

/** Open the newest lab's report so the report surface is covered too. */
async function captureReport(page: Page, width: number, theme: string) {
  await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
  await settle(page);

  const recent = page.locator(".studio-recents button").first();
  const appeared = await recent
    .waitFor({ state: "visible", timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  if (!appeared) {
    console.log("  (no lab in the sidebar — report screenshot skipped)");
    return;
  }
  await recent.click();
  await settle(page);

  const exportButton = page.getByRole("button", { name: /export report/i }).first();
  if ((await exportButton.count()) === 0) {
    console.log("  (no report button found — report screenshot skipped)");
    return;
  }
  await exportButton.click();
  await page.locator(".report-dialog").waitFor({ state: "visible", timeout: 15_000 });
  await settle(page);
  const file = path.join(OUT_DIR, `report-${theme}-${width}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log(`  ${file}`);

  // Extra evidence for the sections that carry the honesty claims.
  for (const [suffix, headingText, selector] of [
    ["coverage", "Requirement coverage", ".report-section h2"],
    ["deviations", "Deviations from the request", ".report-section h2"],
    ["ping", "Ping matrix", ".report-walkthrough li strong"],
  ] as const) {
    const heading = page.locator(selector, { hasText: headingText }).first();
    if ((await heading.count()) === 0) continue;
    await heading.scrollIntoViewIfNeeded();
    await settle(page);
    const sectionFile = path.join(OUT_DIR, `report-${suffix}-${theme}-${width}.png`);
    await page.screenshot({ path: sectionFile, fullPage: false });
    console.log(`  ${sectionFile}`);
  }
  await page.keyboard.press("Escape");
}

async function main(): Promise<void> {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser: Browser = await chromium.launch();
  let failures = 0;

  for (const theme of THEMES) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: theme === "light" ? "light" : "dark",
      reducedMotion: "reduce",
    });
    await context.addInitScript((value: string) => {
      try {
        localStorage.setItem("packetpilot-theme", value);
      } catch {
        // storage unavailable
      }
      if (document.documentElement) {
        document.documentElement.dataset.theme = value;
      }
    }, theme);

    const authenticated = await login(context);
    if (!authenticated) {
      console.log(`! could not authenticate for ${theme} — /app will redirect to /login`);
    }

    for (const viewport of VIEWPORTS) {
      const page = await context.newPage();
      page.on("pageerror", (error) => console.log(`  ! page error: ${error.message}`));

      for (const target of PAGES) {
        try {
          await page.setViewportSize(viewport);
          await page.goto(`${BASE}${target.route}`, { waitUntil: "domcontentloaded" });
          if (target.auth && page.url().includes("/login")) {
            console.log(`  (${target.name}: redirected to login — skipped)`);
            failures += 1;
            continue;
          }
          await capture(page, target.name, viewport.width, theme);
        } catch (error) {
          failures += 1;
          console.log(`  ! ${target.name} ${theme} ${viewport.width}: ${String(error)}`);
        }
      }

      if (authenticated) {
        try {
          await captureReport(page, viewport.width, theme);
        } catch (error) {
          failures += 1;
          console.log(`  ! report ${theme} ${viewport.width}: ${String(error)}`);
        }
      }
      await page.close();
    }
    await context.close();
  }

  await browser.close();
  console.log(failures === 0 ? "screenshots complete" : `screenshots complete with ${failures} skipped/failed`);
  if (failures > 0) process.exitCode = 1;
}

await main();
