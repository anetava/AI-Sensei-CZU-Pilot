import { chromium } from "@playwright/test";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
for (const [width, height] of [
  [1440, 980],
  [390, 844],
  [820, 1100],
  [1150, 860],
]) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(process.env.APP_URL || "http://127.0.0.1:3000");
  await p.locator("h1").waitFor({ timeout: 4000 });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: "/tmp/ante" + width + ".jpg",
    quality: 90,
    animations: "disabled",
  });
  console.log(
    width,
    await p.evaluate(() => document.documentElement.scrollWidth),
  );
  await p.close();
}
await browser.close();
