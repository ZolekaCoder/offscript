import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on("console", (m) => m.type() === "error" && errs.push(m.text())); pg.on("pageerror", (e) => errs.push(e.message));
const out = "/private/tmp/claude-501/s/976840947077/scratchpad/";
await pg.goto("http://localhost:3000/"); await pg.screenshot({ path: out + "s-home.png" });
console.log("home h1:", await pg.locator("h1").innerText());
await pg.getByRole("button", { name: "Explore an example project" }).first().click();
await pg.waitForURL("**/business"); await pg.waitForLoadState("networkidle");
await pg.screenshot({ path: out + "s-business.png" });
for (const r of ["audience", "story", "ideas", "production", "settings"]) {
  await pg.goto("http://localhost:3000/" + r); await pg.waitForLoadState("networkidle");
  await pg.screenshot({ path: out + `s-${r}.png`, fullPage: r === "production" });
  const t = await pg.locator("body").innerText();
  console.log(r, "ok; r-numbers in main:", (await pg.locator(".work").first().innerText().catch(() => "")).match(/\br\d+\b/g)?.length ?? 0, t.includes("One session") ? "(session reuse shown)" : "");
}
await pg.goto("http://localhost:3000/");
await pg.getByRole("button", { name: "Start my content strategy" }).nth(1).click();
await pg.waitForURL("**/onboarding"); await pg.waitForLoadState("networkidle");
await pg.screenshot({ path: out + "s-onboarding.png" });
console.log("onboarding fields:", await pg.locator("input,textarea").count());
console.log("errors:", errs);
await b.close();
