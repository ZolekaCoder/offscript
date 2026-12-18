import { chromium } from "playwright-core";
const out = "/private/tmp/claude-501/s/976840947077/scratchpad/";
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const errs = [];
for (const [w, h, tag] of [[1440, 900, "d"], [390, 844, "m"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
  for (const u of (process.argv[2] ?? "story,creative,plan").split(",")) {
    await p.goto("http://localhost:3000/" + u, { waitUntil: "networkidle" });
    await p.screenshot({ path: `${out}${u}-${tag}.png`, fullPage: tag === "d" });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (ov) errs.push(`${u} ${tag}: horizontal overflow`);
  }
}
console.log(errs.length ? errs.join("\n") : "no console errors");
await b.close();
