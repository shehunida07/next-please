import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const APP = new URL("../index.html", import.meta.url).href;

test.use({ contextOptions: { reducedMotion: "reduce" } });
test.beforeEach(async ({ page }) => { await page.goto(APP); });

test("the simulation agrees with queueing theory (Erlang C)", async ({ page }) => {
  // Very long days, so the quiet start hardly matters. One run can be 7% off by chance,
  // so each case averages 12 independent runs.
  const results = await page.evaluate(() => [[20, 7, 3], [20, 7, 4], [6, 6, 1], [30, 8, 5]].map(([perHour, serviceMinutes, counters]) => {
    let total = 0;
    for (let run = 1; run <= 12; run++) {
      const served = serve(createVisitors({ perHour, serviceMinutes }, run * 7919, 600000), counters, false);
      total += served.reduce((sum, v) => sum + v.start - v.arrive, 0) / served.length;
    }
    return { simulated: total / 12, theory: erlangWait({ perHour, serviceMinutes, counters }) };
  }));
  for (const { simulated, theory } of results) expect(Math.abs(simulated / theory - 1)).toBeLessThan(0.03);
});

test("no counter ever serves two people, and nobody is served before arriving", async ({ page }) => {
  const problems = await page.evaluate(() => {
    let count = 0;
    for (const separate of [true, false]) for (let seed = 1; seed <= 20; seed++) {
      const freeAt = {};
      for (const v of serve(createVisitors({ perHour: 30, serviceMinutes: 7 }, seed), 3, separate)) {
        if (v.start < v.arrive || v.start < (freeAt[v.counter] ?? 0)) count++;
        freeAt[v.counter] = v.end;
      }
    }
    return count;
  });
  expect(problems).toBe(0);
});

test("recommends the number of counters with the lowest full cost", async ({ page }) => {
  const best = await page.evaluate(() => {
    const totals = Array.from({ length: 10 }, (_, i) => averageDay(settings({ counters: i + 1 })).total);
    return totals.indexOf(Math.min(...totals)) + 1;
  });
  await expect(page.locator("#verdict")).toHaveText(`Open ${best} counters, not 3.`);
  await page.locator(".bar").nth(best - 1).click();
  await expect(page.locator("#verdict")).toHaveText(`${best} counters is the right number.`);
  await expect(page.locator("#counters")).toHaveValue(String(best));
});

test("if visitors' time is worth nothing, the model tells the office to save on staff", async ({ page }) => {
  await page.getByText("What an hour is worth").click();
  await page.getByLabel("One visitor hour, in lek").fill("0");
  const waiting = await page.locator(".bar .waiting").evaluateAll((all) => all.map((el) => el.offsetHeight));
  expect(Math.max(...waiting)).toBe(0);
  await expect(page.locator("#verdict")).toContainText(/^Open [12] counter/);
});

test("one shared line is faster than a line at each counter", async ({ page }) => {
  const numbers = (await page.locator("#lines").innerText()).match(/\d+\.\d/g).map(Number);
  expect(numbers[0]).toBeLessThan(numbers[1]);
  const before = await page.locator("#wait").innerText();
  await page.getByLabel("A line at each counter").check();
  await expect(page.locator("#wait")).not.toHaveText(before);
});

test("the day can be played, paused and moved through", async ({ page }) => {
  await page.locator("#time").fill("120");
  await expect(page.locator("#clock")).toHaveText("10:00");
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.locator("#clock")).not.toHaveText("10:00");
  await page.getByRole("button", { name: "Pause" }).click();
  const stopped = await page.locator("#clock").innerText();
  await page.waitForTimeout(300);
  await expect(page.locator("#clock")).toHaveText(stopped);
});

test("extreme settings still give usable numbers", async ({ page }) => {
  for (const [perHour, minutes, counters] of [[40, 12, 1], [4, 2, 10]]) {
    await page.locator("#perHour").fill(String(perHour));
    await page.locator("#serviceMinutes").fill(String(minutes));
    await page.locator("#counters").fill(String(counters));
    for (const id of ["#wait", "#nine", "#cost", "#why"]) await expect(page.locator(id)).not.toHaveText(/NaN|Infinity|undefined|^$/);
  }
});

test("accessible, and fits a small phone", async ({ page }) => {
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
  }
});
