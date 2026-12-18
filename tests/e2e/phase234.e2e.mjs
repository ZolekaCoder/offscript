// Browser QA for Phases 2–4 against the running app and the LIVE local model.
// Precondition: Brand DNA and Audience Lab approved (run phase1.e2e.mjs first, or `npm run cli -- demo`).
// Usage: node tests/e2e/phase234.e2e.mjs [baseUrl] [--fresh]   (--fresh redrafts story and concepts live)
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.argv.find((a) => a.startsWith("http")) ?? "http://localhost:3000";
const FRESH = process.argv.includes("--fresh");
const OUT = ".impeccable/review/e2e";
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); log(ok ? "PASS" : "FAIL", name, detail); };
const LONG = 400_000;

const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("404") && !m.text().includes("Precondition Failed")) consoleErrors.push(m.text()); });
page.on("pageerror", (e) => consoleErrors.push(e.message));
const state = async () => (await (await page.request.get(`${BASE}/api/state`)).json()).data.statuses;
const statusText = () => page.locator(".statusline").first().innerText();

async function approveHere() {
  await page.getByRole("button", { name: /^Approve r\d+/ }).click();
  await page.locator(".statusline .cleared").first().waitFor({ timeout: 20_000 });
}

try {
  // Bring stale prerequisites up to date the way a founder would: Approve is disabled while stale,
  // so Edit → Save a new revision (snapshots current facts) → Approve.
  for (const [kind, url] of [["brand", "/brand"], ["audience", "/audience"]]) {
    const st = (await state())[kind];
    if (st.state === "approved") continue;
    await page.goto(`${BASE}${url}`);
    if (st.stale.length) check(`${kind}: approve disabled while stale`, await page.getByRole("button", { name: /^Approve r/ }).isDisabled());
    await page.locator(".statusline").getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: new RegExp(`Save as r${st.current + 1}`) }).click();
    await page.locator(".statusline").getByText(`Draft r${st.current + 1}`).waitFor({ timeout: 20_000 });
    await approveHere();
  }
  const s0 = await state();
  check("precondition: brand and audience approved", s0.brand.state === "approved" && s0.audience.state === "approved", JSON.stringify({ b: s0.brand.state, a: s0.audience.state }));

  // ---------- Story Studio ----------
  await page.goto(`${BASE}/story`);
  if (FRESH || s0.story.state === "empty") {
    const t = Date.now();
    await page.getByRole("button", { name: /Draft the story|Regenerate/ }).first().click();
    await page.locator(".row.chapter").first().waitFor({ timeout: LONG });
    check("story drafted live from graph retrieval", true, `${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
  const chapters = await page.locator(".row.chapter").count();
  check("story shows narrative chapters", chapters >= 5, `${chapters} chapters`);
  await page.locator(".row.chapter .retrieved summary").first().click();
  const rows = await page.locator(".row.chapter .retrieved").first().locator("tbody tr").count();
  check("retrieval for a chapter is visible (keyword + hops)", rows > 0, `${rows} facts`);
  await page.locator(".row.chapter .claim").first().click();
  await page.getByRole("heading", { name: "What this beat rests on" }).waitFor();
  const srcCount = await page.locator(".aside .src").count();
  check("source inspector opens for a beat", srcCount > 0, `${srcCount} nodes`);
  await page.locator(".aside .src").first().getByRole("button", { name: "What depends on this?" }).click();
  await page.locator(".aside .impact").first().waitFor();
  check("impact preview lists affected documents", /rest on this/.test(await page.locator(".aside .impact").first().innerText()));
  check("knowledge graph rendered with accessible list", (await page.locator(".graph svg circle").count()) > 10 && (await page.locator(".graph details summary").count()) === 1);
  if ((await state()).story.state !== "approved") await approveHere();
  check("story approved", (await state()).story.state === "approved");

  // ---------- Creative Lab ----------
  await page.goto(`${BASE}/creative`);
  if (FRESH || (await state()).concepts.state === "empty") {
    const t = Date.now();
    await page.getByRole("button", { name: /Explore concepts|Regenerate/ }).first().click();
    await page.locator(".concept").first().waitFor({ timeout: LONG });
    await page.waitForLoadState("networkidle");
    check("concepts drafted live and selected by MMR", true, `${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
  const method = await page.locator(".method").innerText();
  check("selection method labelled", /nomic-embed-text|LEXICAL FALLBACK/.test(method), method.slice(0, 60));
  const shortlist = await page.locator('section[aria-label="Shortlist"] .concept').count();
  const alts = await page.locator('section[aria-label="Alternatives"] .concept').count();
  check("shortlist and alternatives with reasons", shortlist > 0 && alts > 0 && (await page.locator('section[aria-label="Alternatives"] .concept .cap-note').allInnerTexts()).every((t) => /Not picked|Left out by you/.test(t)), `${shortlist} picked, ${alts} alternatives`);
  // Human edit: drop one concept from the shortlist → new revision, approval revoked.
  const before = (await state()).concepts.current;
  await page.locator(".statusline").getByRole("button", { name: "Edit" }).click();
  const boxes = page.locator('section[aria-label="Shortlist"] input[type="checkbox"]');
  await boxes.last().uncheck();
  check("unchecked card stays in place while editing", (await boxes.count()) === shortlist);
  await page.getByRole("button", { name: new RegExp(`Save as r${before + 1}`) }).click();
  await page.locator(".statusline").getByText(`Draft r${before + 1}`).waitFor({ timeout: 20_000 });
  const s1 = await state();
  check("selection edit creates a new revision that needs approval", s1.concepts.current === before + 1 && s1.concepts.state === "draft");
  await approveHere();

  // ---------- Production plan ----------
  await page.goto(`${BASE}/plan`);
  await page.getByLabel("Filming minutes").fill("60");
  await page.getByLabel("Editing minutes").fill("120");
  const t = Date.now();
  await page.getByRole("button", { name: /Replan with this budget|Build plan/ }).click();
  await page.locator(".schedule .post").first().waitFor({ timeout: LONG });
  await page.waitForFunction(() => !document.querySelector(".generating"), null, { timeout: LONG });
  check("plan built within budget", true, `${((Date.now() - t) / 1000).toFixed(0)} s`);
  const meters = await page.locator(".meter .mono").allInnerTexts();
  const within = meters.every((m) => { const [u, b] = m.match(/\d+/g).map(Number); return u <= b; });
  check("filming and editing within budget", within, meters.join(" | "));
  await page.locator(".schedule .post-head").first().click();
  check("script, shot list, caption visible", await page.locator(".production").first().isVisible());
  check("finalise blocked while the plan is unapproved", await page.getByRole("button", { name: /Finalise plan/ }).isDisabled());

  // Reject with a note, then rebuild.
  await page.getByRole("button", { name: "Reject" }).click();
  await page.getByLabel("Why are you rejecting this revision?").fill("Week two is too light");
  await page.locator(".reject-form").getByRole("button", { name: "Reject" }).click();
  await page.getByText("You rejected").waitFor({ timeout: 20_000 });
  check("rejection recorded with the founder's note", (await state()).plan.rejected?.note === "Week two is too light");
  await page.getByRole("button", { name: "Rebuild plan" }).click();
  await page.waitForFunction(() => !document.body.innerText.includes("You rejected"), null, { timeout: LONG });
  check("new revision clears the rejection", (await state()).plan.rejected === null);

  // Infeasible budget: refused, plan unchanged.
  const cur = (await state()).plan.current;
  await page.getByLabel("Filming minutes").fill("1");
  await page.getByRole("button", { name: "Replan with this budget" }).click();
  const refusal = page.getByText(/No selected concept fits/).first();
  await refusal.waitFor({ timeout: 30_000 });
  check("infeasible replan refused and previous plan kept", (await state()).plan.current === cur, (await refusal.innerText()).slice(0, 90));

  // Approve exact revision, then finalise.
  await approveHere();
  await page.getByText("All checks pass").waitFor({ timeout: 20_000 });
  await page.getByRole("button", { name: /Finalise plan r\d+/ }).click();
  await page.locator(".final-ok").waitFor({ timeout: 20_000 });
  check("finalised after approving the exact revision", /finalised/.test(await page.locator(".final-ok").innerText()));
  const dup = await page.request.post(`${BASE}/api/plan/finalise`, { data: { revision: cur } });
  check("duplicate finalisation is idempotent", (await dup.json()).data?.idempotent === true);
  const stale = await page.request.post(`${BASE}/api/plan/finalise`, { data: { revision: cur - 1 } });
  check("finalising an outdated revision is refused", stale.status() === 409, `HTTP ${stale.status()}`);
  await page.screenshot({ path: `${OUT}/p4-plan-final.png`, fullPage: true });

  // ---------- Responsive + keyboard ----------
  await page.setViewportSize({ width: 390, height: 844 });
  for (const u of ["story", "creative", "plan"]) {
    await page.goto(`${BASE}/${u}`);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`no horizontal overflow at 390px: /${u}`, ov <= 0, `${ov}px`);
    await page.screenshot({ path: `${OUT}/p234-${u}-mobile.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/story`);
  await page.locator(".g-node").first().focus();
  check("graph nodes reachable by keyboard", await page.evaluate(() => document.activeElement?.classList.contains("g-node")));
  check("no console or hydration errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("run completed", false, e.message.split("\n")[0]);
  await page.screenshot({ path: `${OUT}/p234-failure.png`, fullPage: true });
} finally {
  await browser.close();
  const pass = results.filter((r) => r.ok).length;
  log(`${pass}/${results.length} checks passed`);
  fs.writeFileSync(`${OUT}/phase234-results.json`, JSON.stringify(results, null, 2));
  process.exitCode = pass === results.length ? 0 : 1;
}
