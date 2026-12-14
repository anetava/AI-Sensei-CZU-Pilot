import { test, expect } from "@playwright/test";
function ui(p) {
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const role = async (name) => {
    await p.locator(".demo").click();
    await p.locator("dialog .listrow").filter({ hasText: name }).click();
    await expect(p.locator("dialog")).toHaveCount(0);
    await expect(p.locator(".profile")).toContainText(name);
  };
  const section = async (name) => {
    if (!(await p.locator("aside").isVisible())) await click("Menu");
    await p.locator("nav:visible").getByRole("button", { name }).click();
  };
  const select = async (name) =>
    p.locator(".lesson").filter({ hasText: name }).first().click();
  const score = async (n, comment) => {
    for (const r of await p.locator("article .tabs").all())
      await r.getByText(String(n), { exact: true }).click();
    await p.getByLabel("Zpětná vazba").fill(comment);
  };
  return { button, click, role, section, select, score };
}
async function width(p) {
  await expect
    .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
    .toBe(p.viewportSize().width);
}
for (const size of [390, 1440]) {
  test(
    "Create, preview, publish, assess, correct and record · " + size,
    async ({ page: p }) => {
      await p.setViewportSize({ width: size, height: 930 });
      p.setDefaultTimeout(4500);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      const { click, role, section, select, score } = ui(p);
      await p.goto("/");
      await click("Připravit novou výuku");
      await width(p);
      await p.getByLabel("Co dnes chcete učit?").fill("Obsluha na terase");
      await p.locator(".choices").getByText("Odborný výcvik").click();
      await p.getByLabel("Cíl výuky").fill("Připravit stůl na letní sezónu.");
      await click("Přidat blok");
      await p
        .getByLabel("Obsah bloku 2")
        .fill("Jak ochráníš ubrousky před větrem?");
      await click("Uložit koncept");
      await select("Obsluha na terase");
      await click("Pohled studenta");
      await expect(p.getByText("Než začneš")).toBeVisible();
      await p.locator("input[type=radio]").nth(1).check();
      for (const c of await p.locator("input[type=checkbox]").all())
        await c.check();
      await click("Požádat o souhlas");
      await expect(
        p.getByText("Jak ochráníš ubrousky před větrem?"),
      ).toBeVisible();
      await click("Zveřejnit pro 2. A");
      await expect(p.getByText("Práce žáků")).toBeVisible();
      await role("Eliška");
      await select("Obsluha na terase");
      await width(p);
      await p.locator("input[type=radio]").nth(1).check();
      for (const c of await p.locator("input[type=checkbox]").all())
        await c.check();
      await click("Požádat o souhlas");
      await expect(p.getByText("Čekáš na souhlas učitele")).toBeVisible();
      await role("Tereza");
      await select("Obsluha na terase");
      await p.locator("input[type=checkbox]").check();
      await click("Povolit výcvik");
      await expect(
        p.getByText("Souhlas vyučujícího", { exact: false }),
      ).toBeVisible();
      await role("Eliška");
      async function submit(text) {
        await select("Obsluha na terase");
        await p.getByLabel("Odpověď 1").fill(text);
        await p.getByLabel("Odpověď 2").fill("Použiji kroužky.");
        await click("Použít ukázkovou fotografii");
        await expect(p.locator(".attachment")).toBeVisible();
        await click("Odevzdat práci");
        await expect(p.getByText("Práce odevzdána")).toBeVisible();
      }
      await submit("Rozložila jsem inventář.");
      await role("Tereza");
      await select("Obsluha na terase");
      await width(p);
      await p.locator(".mark").click();
      await score(2, "Přidej sklenici.");
      await click("Vrátit k opravě");
      await expect(p.locator(".review")).toHaveCount(1);
      await role("Eliška");
      await submit("Přidala jsem sklenici na vodu.");
      await role("Tereza");
      await select("Obsluha na terase");
      await expect(p.locator(".pin")).toHaveCount(2);
      await expect(p.locator(".pin i")).toHaveCount(1);
      await score(4, "Výborně.");
      await p.locator("input[type=checkbox]").check();
      await click("Schválit práci");
      await expect(p.locator(".review")).toHaveCount(2);
      await role("Eliška");
      await select("Obsluha na terase");
      await p.getByRole("textbox").fill("Příště si připravím sklenici předem.");
      await p.locator("input[type=checkbox]").check();
      await click("Uložit do portfolia");
      await expect(p.getByText("Další krok")).toBeVisible();
      await p.reload();
      await section("Portfolio");
      await expect(p.locator(".tile")).toContainText("Příště si připravím");
      await expect
        .poll(() => p.locator(".tile img").evaluate((img) => img.naturalWidth))
        .toBeGreaterThan(0);
      await section("Odborný výcvik");
      await click("Deník výcviku");
      await expect(p.locator("article")).toContainText("Přidala jsem sklenici");
      await width(p);
      expect(errors).toEqual([]);
    },
  );
}
test("Library, search, simple lesson, ADAPTIO and settings", async ({
  page: p,
}) => {
  const { click, section, role } = ui(p);
  await p.goto("/");
  await click("Z knihovny");
  await expect(p.locator(".tile")).toHaveCount(6);
  await p.locator(".tile").nth(1).click();
  await click("Zveřejnit pro 2. A");
  await expect(p.getByText("Práce žáků")).toBeVisible();
  await section("Můj rozvoj");
  await p.getByLabel("Můj cíl").fill("Dát žákům čas");
  await p.getByLabel("Reflexe a důkaz").fill("Více různých odpovědí");
  await click("Uložit do profesního portfolia");
  await expect(p.getByText("Více různých odpovědí")).toBeVisible();
  await role("Adam");
  await p.locator(".search").click();
  await p.locator("dialog input").fill("Komunikace");
  await p.locator("dialog .listrow").first().click();
  await p
    .getByRole("textbox")
    .fill("Omlouvám se za čekání. Jak vám mohu pomoci?");
  await click("Odevzdat práci");
  await expect(p.getByText("Práce odevzdána")).toBeVisible();
  await click("Nastavení");
  await p.locator("dialog select").selectOption("en");
  await p.keyboard.press("Escape");
  await expect(p.locator("nav")).toContainText("Today");
});
test("Table setting practice is usable from the student preview", async ({
  page: p,
}) => {
  await p.goto("/");
  const { click, select } = ui(p);
  await select("Slavnostní prostírání");
  await click("Pohled studenta");
  await p.locator("input[type=radio]").nth(1).check();
  for (const c of await p.locator("input[type=checkbox]").all())
    await c.check();
  await click("Požádat o souhlas");
  const table = p.locator(".table");
  await table.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      table.evaluate(
        (el) =>
          el.classList.contains("flat") ||
          el.querySelector("button").style.left.length > 0,
      ),
    )
    .toBe(true);
  await table.locator("button").nth(1).click();
  await click("Zkontrolovat");
  await expect(p.getByText("Vidlička patří po levé ruce.")).toBeVisible();
  await click("Znovu");
  for (const slot of await table.locator("button").all()) await slot.click();
  await click("Zkontrolovat");
  await expect(p.getByText(/Výborně. Všechny/)).toBeVisible();
  if (await p.locator(".table canvas").isVisible()) {
    await p.locator(".lab").screenshot({ path: "/tmp/antetable.jpg" });
    await click("2D");
  }
  await expect(table).toContainText("Vlevo od talíře · Vidlička");
});
test("Two isolated browsers join the same demo and receive approval without reload", async ({
  browser,
  page: p,
}) => {
  await p.goto("/");
  const second = await browser.newPage({
    viewport: { width: 1024, height: 810 },
  });
  await second.goto("/");
  const { click, select } = ui(p);
  await click("Nastavení");
  const code = await p.locator("code").textContent();
  await p.keyboard.press("Escape");
  await second.locator(".demo").click();
  await second.getByText("Propojit další zařízení").click();
  await second.getByLabel("Kód jiného dema").fill(code);
  await ui(second).click("Přejít do dema");
  await expect(second.locator("dialog")).toHaveCount(0);
  await ui(second).role("Adam");
  await ui(second).select("Slavnostní prostírání");
  await expect(second.getByText("Čekáš na souhlas učitele")).toBeVisible();
  await select("Slavnostní prostírání");
  await p.locator("input[type=checkbox]").check();
  await click("Povolit výcvik");
  await expect(second.getByText("Tvoje zadání")).toBeVisible({
    timeout: 13000,
  });
  await second.close();
});
