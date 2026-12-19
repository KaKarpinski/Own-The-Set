import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";
import { buildActivePlan } from "./helpers/plans";

// The service worker is registered only in production builds (CI runs `pnpm start`).
test.skip(!process.env.CI, "the service worker runs only in a production build");

/** Waits until the service worker controls the page, then reloads so it keeps this page. */
async function keepPageOffline(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise((resolve) =>
      navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
    );
  });
  await page.reload();
}

test("the app is installable: manifest, icons and a service worker", async ({ page }) => {
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Own The Set", start_url: "/app", display: "standalone" });
  for (const icon of manifest.icons as { src: string }[]) {
    expect((await page.request.get(icon.src)).ok()).toBe(true);
  }

  const worker = await page.request.get("/serwist/sw.js");
  expect(worker.ok()).toBe(true);
  expect(worker.headers()["content-type"]).toContain("javascript");
  // The offline page is fetched again after every build, or it would link to deleted chunks.
  const buildId = readFileSync(".next/BUILD_ID", "utf-8").trim();
  expect(await worker.text()).toMatch(new RegExp(`revision:"${buildId}",url:"/offline"`));
});

// The step 7 criterion: offline start, 3 sets, network back, data in Supabase without duplicates.
test("without any network the athlete starts a workout, logs 3 sets and syncs them once", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { trainer, athlete: page } = await trainerWithAthlete(browser, "pwa-offline");
  await buildActivePlan(trainer);

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Blok treningowy" })).toBeVisible();
  await keepPageOffline(page);
  await expect(page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" })).toBeVisible();

  await page.context().setOffline(true);

  // A full reload with no server at all: the home comes from the service worker.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Blok treningowy" })).toBeVisible();

  // The workout page was never loaded: the offline page opens it from the phone's copy.
  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  await expect(page).toHaveURL(/\/app\/workouts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Tydzień 1 · Dzień A" })).toBeVisible();

  const trapBar = page.getByRole("article", { name: "Martwy ciąg trap bar" });
  for (const set of ["1", "2", "3"]) {
    await trapBar
      .getByRole("button", { name: `Zalicz: seria ${set}, Martwy ciąg trap bar` })
      .click();
    await expect(trapBar).toContainText(`${set}/3`);
  }
  await expect(page.getByLabel(/Czeka na sieć, niewysłane zmiany: \d+/)).toBeVisible();

  await page.reload();
  await expect(trapBar).toContainText("3/3");

  // Any other page it has no copy of says so instead of the browser's error page.
  const other = await page.context().newPage();
  await other.goto("/trainer");
  await expect(other.getByRole("heading", { name: "Brak połączenia" })).toBeVisible();
  await other.close();

  // The home copy still offers the start: it opens the same workout instead of a second one.
  const workoutUrl = page.url();
  await page.goto("/app");
  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  await expect(page).toHaveURL(workoutUrl);
  await expect(trapBar).toContainText("3/3");

  // Back online on the home: it sends the waiting changes itself and then shows the workout.
  await page.goto("/app");
  await page.context().setOffline(false);
  await expect(page.getByRole("link", { name: /Kontynuuj trening/ })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("link", { name: /Kontynuuj trening/ }).click();
  await expect(page).toHaveURL(workoutUrl);
  await expect(trapBar).toContainText("3/3");
  await expect(page.getByLabel("Zapisano")).toBeVisible();

  // The summary is read from the database: one workout, each set exactly once.
  await page.getByRole("button", { name: /Zakończ trening · 3\/\d+ serii/ }).click();
  await page
    .getByRole("dialog", { name: "Zakończyć trening?" })
    .getByRole("button", { name: "Zakończ" })
    .click();
  await expect(page.getByText("TRENING ZAKOŃCZONY")).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Martwy ciąg trap bar" }),
  ).toContainText(/^Martwy ciąg trap bar70 × 8, 70 × 8, 70 × 8$/);

  await page.getByRole("link", { name: "Wróć do strony głównej" }).click();
  await expect(page.getByRole("listitem", { name: "Dzień A" })).toContainText("Zrobiony");
  await expect(page.getByRole("link", { name: /Kontynuuj trening/ })).toHaveCount(0);
});
