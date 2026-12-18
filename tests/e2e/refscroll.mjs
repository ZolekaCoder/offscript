// Scrolls a reference page fully (forcing lazy images) and captures viewport frames that contain product imagery.
import { chromium } from "playwright-core";
const [name, url, frames = "6"] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
await p.waitForTimeout(3000);
await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 150)); } scrollTo(0, 0); });
await p.evaluate(() => document.querySelectorAll("img[loading=lazy], img[data-src]").forEach((i) => { if (i.dataset.src) i.src = i.dataset.src; i.loading = "eager"; }));
await p.waitForTimeout(3000);
const imgs = await p.evaluate(() => [...document.images].filter((i) => i.naturalWidth > 700).map((i) => { const r = i.getBoundingClientRect(); return { y: r.top + scrollY, alt: i.alt.slice(0, 60) }; }));
let n = 0;
for (const im of imgs) { if (n >= Number(frames)) break; await p.evaluate((y) => scrollTo(0, Math.max(0, y - 80)), im.y); await p.waitForTimeout(800); await p.screenshot({ path: `.impeccable/reference/ui/${name}-img${++n}.png` }); console.log(n, im.alt); }
await b.close();
