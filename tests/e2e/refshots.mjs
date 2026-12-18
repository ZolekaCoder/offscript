// Captures public product/marketing pages of the brief's human-designed references, for design research only (gitignored).
import { chromium } from "playwright-core";
const OUT = ".impeccable/reference/ui/";
const PAGES = (process.env.PAGES ? JSON.parse(process.env.PAGES) : [
  ["buffer-publish", "https://buffer.com/publish"],
  ["studiobinder-shotlist", "https://www.studiobinder.com/shot-list-storyboard/"],
  ["milanote-home", "https://milanote.com/"],
  ["milanote-storyboard", "https://milanote.com/templates/storyboards"],
  ["descript-home", "https://www.descript.com/"],
  ["typeform-home", "https://www.typeform.com/"],
  ["canva-home", "https://www.canva.com/"],
]);
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" });
for (const [name, url] of PAGES) {
  const p = await ctx.newPage();
  try {
    await p.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await p.waitForTimeout(3500);
    for (const sel of ["#onetrust-accept-btn-handler", "button:has-text('Accept all')", "button:has-text('Accept')", "button:has-text('I agree')"]) {
      const el = p.locator(sel).first();
      if (await el.isVisible().catch(() => false)) { await el.click().catch(() => {}); break; }
    }
    await p.screenshot({ path: `${OUT}${name}-1.png` });
    await p.mouse.wheel(0, 900); await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}${name}-2.png` });
    await p.mouse.wheel(0, 900); await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}${name}-3.png` });
    console.log("ok", name, (await p.title()).slice(0, 60));
  } catch (e) { console.log("fail", name, e.message.split("\n")[0]); }
  await p.close();
}
await b.close();
