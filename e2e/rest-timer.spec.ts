import { expect, test, type Page } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";
import { buildActivePlan } from "./helpers/plans";

/** Counts `navigator.vibrate` calls: the end-of-rest signal (headless browsers do not vibrate). */
async function recordVibrations(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { vibrations: number };
    w.vibrations = 0;
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: () => {
        w.vibrations += 1;
        return true;
      },
    });
  });
  return () => page.evaluate(() => (window as unknown as { vibrations: number }).vibrations);
}

/** The phone is locked for `ms`: no timers run, then the page is visible again. */
async function lockFor(page: Page, ms: number) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + ms);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

test("rest timer starts only by hand, survives a locked screen and a reload", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const { trainer, athlete: page } = await trainerWithAthlete(browser, "rest-timer");
  await buildActivePlan(trainer);
  const vibrations = await recordVibrations(page);
  await page.clock.install();

  await page.goto("/app");
  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  await expect(page.getByRole("heading", { name: "Tydzień 1 · Dzień A" })).toBeVisible();
  const clock = page.getByRole("timer", { name: "Pozostały czas przerwy" });
  const startButton = (time: string) =>
    page.getByRole("button", { name: `Uruchom przerwę ${time}` });

  // Logging a set does not start the rest; it suggests the rest of the exercise just done.
  await expect(startButton("2:00")).toBeVisible();
  await page.getByRole("button", { name: "Zalicz: seria 1, Plank bokiem" }).click();
  await expect(startButton("1:00")).toBeVisible();
  await page.getByRole("button", { name: "Zalicz: seria 1, Martwy ciąg trap bar" }).click();
  await expect(startButton("2:00")).toBeVisible();
  await expect(clock).toHaveCount(0);

  await startButton("2:00").click();
  await expect(clock).toHaveText("2:00");
  await page.getByRole("button", { name: "Dodaj 15 sekund" }).click();
  await expect(clock).toHaveText("2:15");
  await page.getByRole("button", { name: "Odejmij 15 sekund" }).click();
  await page.getByRole("button", { name: "Odejmij 15 sekund" }).click();
  await expect(clock).toHaveText("1:45");

  // Locked for 60 s: the time left is right as soon as the athlete is back.
  await lockFor(page, 60_000);
  await expect(clock).toHaveText(/^0:4[45]$/);

  // A reload in the middle keeps the rest.
  await page.reload();
  await expect(clock).toHaveText(/^0:4[3-5]$/);

  // The end: one signal, "KONIEC PRZERWY", and nothing starts by itself.
  await page.clock.fastForward(46_000);
  const over = page.getByRole("button", { name: "Przerwa skończona. Uruchom nową przerwę 2:00" });
  await expect(over).toBeVisible();
  await expect.poll(vibrations).toBe(1);
  await page.clock.fastForward(5 * 60_000);
  await expect(over).toBeVisible();
  await expect(clock).toHaveCount(0);
  expect(await vibrations()).toBe(1);

  // Only a tap starts the next rest; "Zakończ wcześniej" stops it without a signal.
  await over.click();
  await expect(clock).toHaveText("2:00");
  await page.getByRole("button", { name: "Zakończ wcześniej" }).click();
  await expect(startButton("2:00")).toBeVisible();
  await page.clock.fastForward(3 * 60_000);
  await expect(startButton("2:00")).toBeVisible();
  expect(await vibrations()).toBe(1);
});
