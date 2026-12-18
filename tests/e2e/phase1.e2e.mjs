// Browser QA for Phase 1 against the running app (npm run dev) and the LIVE local model.
// Usage: node tests/e2e/phase1.e2e.mjs [baseUrl]   — resets the workspace first.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = ".impeccable/review/e2e";
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); log(ok ? "PASS" : "FAIL", name, detail); };

const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", (e) => consoleErrors.push(e.message));

try {
  await page.request.post(`${BASE}/api/workspace`, { data: { action: "reset", confirm: "RESET" } });

  // Generation must be refused before onboarding is confirmed.
  const early = await page.request.post(`${BASE}/api/docs/brand/generate`);
  check("brand generation blocked before onboarding", early.status() === 412, `HTTP ${early.status()}`);

  // ---- Onboarding ----
  await page.goto(`${BASE}/onboarding`);
  await page.getByRole("button", { name: "Load synthetic demo" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Company name").waitFor();
  check("demo loaded into draft", (await page.getByLabel("Company name").inputValue()) === "Cadence");

  // Autosave: change a field, reload, see it persisted.
  await page.getByLabel("What it does, in one line").fill("An AI study planner that turns every syllabus into one realistic week-by-week plan (edited).");
  await page.waitForTimeout(1500);
  await page.reload();
  check("draft autosaves across reload", (await page.getByLabel("What it does, in one line").inputValue()).includes("(edited)"));

  // Validation: blank a required field and try to confirm.
  await page.getByLabel("Company name").fill("");
  await page.getByRole("button", { name: /^5\. Review/ }).click();
  await page.getByRole("button", { name: /Confirm onboarding r1/ }).click();
  await page.locator(".field .err", { hasText: "Company name is required" }).waitFor({ timeout: 5000 });
  check("validation error returns user to the step", await page.getByLabel("Company name").isVisible());
  check("validation summary names step and field", (await page.getByRole("alert").filter({ hasText: "Not confirmed yet" }).innerText()).includes("Step 1, Company: Company name is required"));
  await page.screenshot({ path: `${OUT}/onboarding-validation.png`, fullPage: true });
  await page.getByLabel("Company name").fill("Cadence");
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: /Continue/ }).click();
  await page.screenshot({ path: `${OUT}/onboarding-review.png`, fullPage: true });
  await page.getByRole("button", { name: /Confirm onboarding r1/ }).click();
  await page.getByText("Confirmed by you").waitFor();
  check("onboarding confirmed as approved r1", await page.locator(".statusline .tag-approved").innerText() === "Cleared r1");

  // ---- Brand DNA (live model) ----
  await page.goto(`${BASE}/brand`);
  const t0 = Date.now();
  await page.getByRole("button", { name: /Draft Brand DNA with/ }).click();
  await page.getByRole("status").filter({ hasText: "Drafting Brand DNA" }).waitFor();
  await page.screenshot({ path: `${OUT}/brand-generating.png` });
  await page.getByRole("button", { name: "Approve r1" }).waitFor({ timeout: 300000 });
  check("live Brand DNA draft created", true, `${((Date.now() - t0) / 1000).toFixed(1)} s wall clock`);
  const firstClaim = page.locator(".claim").first();
  await firstClaim.click();
  check("selecting a claim marks its sources", (await firstClaim.getAttribute("aria-pressed")) === "true" && (await page.locator(".src.cited").count()) > 0, `${await page.locator(".src.cited").count()} sources highlighted`);
  await page.screenshot({ path: `${OUT}/brand-draft.png`, fullPage: true });

  // Stale approval cannot be used.
  const stale = await page.request.post(`${BASE}/api/docs/brand/approve`, { data: { revision: 99 } });
  check("approving a non-current revision is refused", stale.status() === 409, `HTTP ${stale.status()}`);

  await page.getByRole("button", { name: "Approve r1" }).click();
  await page.locator(".statusline .cleared", { hasText: "CLEARED r1" }).waitFor();
  check("founder approved Brand DNA r1", true);

  // Edit after approval → r2, approval revoked and visible.
  await page.getByRole("button", { name: "Edit" }).click();
  const ta = page.locator(".edit-claim textarea").first();
  await ta.fill((await ta.inputValue()) + " Edited by the founder.");
  await page.locator(".edit-claim").first().getByLabel("Mark as hypothesis").check();
  await page.getByRole("button", { name: "Save as r2" }).click();
  await page.getByText("Approval of r1 was revoked").waitFor();
  check("edit creates r2 and revokes r1 approval", await page.locator(".statusline .tag-revoked").isVisible());
  check("founder downgrade to hypothesis kept", (await page.locator(".claim").first().getAttribute("class")).includes("basis-hypothesis"));
  await page.screenshot({ path: `${OUT}/brand-revoked.png`, fullPage: true });
  await page.getByRole("button", { name: "Approve r2" }).click();
  await page.locator(".statusline .cleared", { hasText: "CLEARED r2" }).waitFor();
  check("Brand DNA r2 approved", true);

  // ---- Audience Lab (feedback ingestion + live model) ----
  await page.goto(`${BASE}/audience`);
  await page.getByRole("button", { name: "Add research note" }).click();
  await page.getByLabel("Source", { exact: true }).fill("Interview, student C, 16 Dec (synthetic)");
  await page.getByLabel("What they said").fill("Group projects are the worst part. Nobody agrees on internal deadlines so everything lands on the last weekend.");
  await page.getByLabel("This is synthetic or demo data").check();
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByText("Group projects are the worst part").waitFor();
  check("research note ingested as citable evidence", (await page.locator(".src", { hasText: "Group projects" }).locator(".mono").textContent()).startsWith("RS-"));

  const t1 = Date.now();
  await page.getByRole("button", { name: /Draft segments with/ }).click();
  await page.getByRole("button", { name: "Approve r1" }).waitFor({ timeout: 300000 });
  check("live audience draft created", true, `${((Date.now() - t1) / 1000).toFixed(1)} s wall clock`);
  const tabs = await page.getByRole("tab").count();
  check("segments navigable", tabs >= 1, `${tabs} segments`);
  const hyp = await page.locator(".claim.basis-hypothesis").count();
  const res = await page.locator(".claim.basis-research").count();
  check("hypotheses and research both labelled", hyp + res > 0, `${res} research, ${hyp} hypotheses in first segment`);
  if (tabs > 1) await page.getByRole("tab").nth(1).click();
  await page.screenshot({ path: `${OUT}/audience-draft.png`, fullPage: true });
  await page.getByRole("button", { name: "Approve r1" }).click();
  await page.locator(".statusline .cleared", { hasText: "CLEARED r1" }).waitFor();
  check("audience r1 approved", true);

  // Targeted invalidation: an onboarding change revokes only documents that rely on the changed field.
  const dependsOn = async (key) => (await (await page.request.get(`${BASE}/api/impact?key=${key}`)).json()).data.docs.map((d) => d.kind);
  const budgetDeps = await dependsOn("ev:ONB-BUDGET");
  await page.goto(`${BASE}/onboarding`);
  await page.getByRole("button", { name: "Edit answers" }).click();
  await page.getByRole("button", { name: /^4\. Time budget/ }).click();
  await page.getByLabel("Filming, minutes per week").fill("30");
  await page.getByRole("button", { name: /^5\. Review/ }).click();
  await page.getByRole("button", { name: /Confirm onboarding r2/ }).click();
  await page.getByText("Confirmed by you").waitFor();
  let st = (await (await page.request.get(`${BASE}/api/state`)).json()).data.statuses;
  check("budget change keeps approvals that never cited the budget", budgetDeps.includes("brand") || st.brand.state === "approved", `brand ${st.brand.state}; cited budget: ${budgetDeps.includes("brand")}`);

  const productDeps = await dependsOn("ev:ONB-PRODUCT");
  await page.getByRole("button", { name: "Edit answers" }).click();
  await page.getByRole("button", { name: /^1\. Company/ }).click();
  await page.getByLabel("The product").fill("A web app that reads course syllabi and builds a weekly study plan; now also exports to Outlook.");
  await page.getByRole("button", { name: /^5\. Review/ }).click();
  await page.getByRole("button", { name: /Confirm onboarding r3/ }).click();
  await page.getByText("Confirmed by you").waitFor();
  st = (await (await page.request.get(`${BASE}/api/state`)).json()).data.statuses;
  check("product change revokes exactly the documents that cite it", ["brand", "audience"].every((k) => productDeps.includes(k) === (st[k].state === "draft")), `cites product: ${productDeps.join(",") || "none"}; brand ${st.brand.state}, audience ${st.audience.state}`);
  if (productDeps.includes("brand")) {
    await page.goto(`${BASE}/brand`);
    check("brand notice names the changed source", await page.getByText(/changed since it was made/).isVisible() && await page.locator(".stale-list").getByText(/Product/).isVisible());
  }

  // Settings / usage log
  await page.goto(`${BASE}/settings`);
  const rows = await page.locator("table").nth(1).locator("tbody tr").count();
  check("usage log lists model runs", rows >= 2, `${rows} runs`);
  await page.screenshot({ path: `${OUT}/settings.png`, fullPage: true });

  // ---- Mobile layout ----
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  for (const p of ["onboarding", "brand", "audience", "settings"]) {
    await m.goto(`${BASE}/${p}`);
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`mobile ${p}: no horizontal overflow`, overflow <= 0, `${overflow}px`);
    await m.screenshot({ path: `${OUT}/mobile-${p}.png`, fullPage: true });
  }

  // Mobile: selecting a claim shows its sources inline.
  await m.goto(`${BASE}/brand`);
  for (const basis of ["research", "hypothesis"]) {
    const c = m.locator(`.claim.basis-${basis}`).first();
    if (await c.count()) {
      await c.click();
      const inline = m.locator(".inline-src").first();
      check(`mobile: inline sources for a ${basis} claim`, await inline.isVisible(), (await inline.innerText()).slice(0, 80));
      await inline.screenshot({ path: `${OUT}/mobile-inline-${basis}-crop.png` });
      await c.scrollIntoViewIfNeeded();
      await m.screenshot({ path: `${OUT}/mobile-inline-${basis}.png` });
    } else check(`mobile: inline sources for a ${basis} claim`, true, "no claim of this basis in this run");
  }

  // Keyboard: focus is visible on first tab stop.
  await page.goto(`${BASE}/brand`);
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check("keyboard focus visible", outline !== "none", outline);
} catch (e) {
  check("e2e run completed", false, e.message.split("\n")[0]);
  await page.screenshot({ path: `${OUT}/failure.png`, fullPage: true });
} finally {
  const hydration = consoleErrors.filter((e) => /hydrat/i.test(e));
  check("no hydration errors in console", hydration.length === 0, hydration[0]?.slice(0, 120) ?? "");
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, consoleErrors }, null, 2));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  log(`${results.length - failed}/${results.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}
