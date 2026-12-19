import { expect, test, type Page } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";
import { buildActivePlan } from "./helpers/plans";

/**
 * The day packs in the app's IndexedDB, read without creating the database and without keeping
 * it open (an open connection would block the app's own version upgrade).
 */
function readDayPacks(page: Page) {
  return page.evaluate(async () => {
    const exists = (await indexedDB.databases()).some((d) => d.name === "own-the-set");
    if (!exists) return [];
    return new Promise<unknown[]>((resolve, reject) => {
      const open = indexedDB.open("own-the-set");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains("dayPacks")) {
          db.close();
          return resolve([]);
        }
        const all = db.transaction("dayPacks").objectStore("dayPacks").getAll();
        all.onsuccess = () => {
          db.close();
          resolve(all.result);
        };
        all.onerror = () => {
          db.close();
          reject(all.error);
        };
      };
    });
  });
}

test("unsent sets survive a reload and reach the database once the network is back", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const { trainer, athlete: page } = await trainerWithAthlete(browser, "workout-offline");
  await buildActivePlan(trainer);

  await page.goto("/app");
  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  await expect(page.getByRole("heading", { name: "Tydzień 1 · Dzień A" })).toBeVisible();
  const trapBar = page.getByRole("article", { name: "Martwy ciąg trap bar" });
  const where = (set: string) => `seria ${set}, Martwy ciąg trap bar`;

  // Supabase cannot be reached; the app itself still loads.
  const blocked = "**/rest/v1/set_logs*";
  await page.route(blocked, (route) => route.abort("internetdisconnected"));

  await trapBar.getByRole("button", { name: `Zalicz: ${where("1")}` }).click();
  await trapBar.getByRole("button", { name: `Zalicz: ${where("2")}` }).click();
  await trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("3")}` }).fill("5");
  await expect(page.getByRole("button", { name: "Ponów zapis" })).toBeVisible();

  // The reload resumes from the phone, not from the server (which has no sets yet).
  await page.reload();
  await expect(trapBar).toContainText("2/3");
  await expect(trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("3")}` })).toHaveValue(
    "5",
  );

  // The network is back: the queue sends both sets.
  await page.unroute(blocked);
  await page.getByRole("button", { name: "Ponów zapis" }).click();
  await expect(page.getByLabel("Zapisano")).toBeVisible();

  await page.getByRole("button", { name: /Zakończ trening · 2\/\d+ serii/ }).click();
  await page
    .getByRole("dialog", { name: "Zakończyć trening?" })
    .getByRole("button", { name: "Zakończ" })
    .click();
  await expect(page.getByText("TRENING ZAKOŃCZONY")).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Martwy ciąg trap bar" }),
  ).toContainText(/^Martwy ciąg trap bar70 × 8, 70 × 8$/);
});

test("a finish that waits for the network survives a reload", async ({ browser }) => {
  test.setTimeout(90_000);
  const { trainer, athlete: page } = await trainerWithAthlete(browser, "finish-offline");
  await buildActivePlan(trainer);

  await page.goto("/app");
  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  const trapBar = page.getByRole("article", { name: "Martwy ciąg trap bar" });
  await trapBar.getByRole("button", { name: "Zalicz: seria 1, Martwy ciąg trap bar" }).click();
  await expect(page.getByLabel("Zapisano")).toBeVisible();

  const blocked = "**/rest/v1/workouts*";
  await page.route(blocked, (route) => route.abort("internetdisconnected"));
  await page.getByRole("button", { name: /Zakończ trening/ }).click();
  const finish = page.getByRole("dialog", { name: "Zakończyć trening?" });
  await finish.getByRole("button", { name: "Zakończ" }).click();
  await expect(finish.getByRole("button", { name: "Czeka na sieć…" })).toBeVisible();

  await page.reload();
  await expect(finish.getByRole("button", { name: "Czeka na sieć…" })).toBeVisible();

  await page.unroute(blocked);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("TRENING ZAKOŃCZONY")).toBeVisible();
  await expect(page.getByText(/Zaliczone serie: 1 z/)).toBeVisible();
});

test("the athlete home keeps the next day on the phone for an offline start", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const { trainer, athlete: page } = await trainerWithAthlete(browser, "day-pack");
  await buildActivePlan(trainer);

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Blok treningowy" })).toBeVisible();

  const readPacks = () => readDayPacks(page);
  await expect.poll(async () => (await readPacks()).length).toBe(1);

  const [pack] = (await readPacks()) as {
    weekNo: number;
    dayLabel: string;
    exercises: {
      exercise: { name: string };
      prescription: { sets: number; targetWeightKg: number | null; supersetGroup: string | null };
    }[];
    library: unknown[];
  }[];
  expect(pack).toMatchObject({ weekNo: 1, dayLabel: "A" });
  expect(pack.exercises.map((e) => e.exercise.name)).toEqual([
    "Martwy ciąg trap bar",
    "Wyprost przedramion siedząc",
    "Uginanie przedramion siedząc",
    "Plank bokiem",
  ]);
  expect(pack.exercises[0].prescription).toMatchObject({ sets: 3, targetWeightKg: 70 });
  expect(pack.exercises[1].prescription.supersetGroup).not.toBeNull();
  expect(pack.library.length).toBeGreaterThan(10);
});

test("a workout starts without Supabase, keeps 3 sets over a reload and syncs without duplicates", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const { trainer, athlete: page } = await trainerWithAthlete(browser, "offline-start");
  await buildActivePlan(trainer);

  await page.goto("/app");
  await expect.poll(async () => (await readDayPacks(page)).length).toBe(1);

  // From here on the phone cannot reach Supabase at all.
  const blocked = "**/rest/v1/**";
  await page.route(blocked, (route) => route.abort("internetdisconnected"));

  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  await expect(page).toHaveURL(/\/app\/workouts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Tydzień 1 · Dzień A" })).toBeVisible();
  await expect(page.getByText("Teraz: Martwy ciąg trap bar · seria 1 · 70 kg × 8")).toBeVisible();

  const trapBar = page.getByRole("article", { name: "Martwy ciąg trap bar" });
  for (const set of ["1", "2", "3"]) {
    await trapBar
      .getByRole("button", { name: `Zalicz: seria ${set}, Martwy ciąg trap bar` })
      .click();
    await expect(trapBar).toContainText(`${set}/3`);
  }
  await expect(trapBar).toContainText("3/3");
  await expect(page.getByRole("button", { name: "Ponów zapis" })).toBeVisible();

  // The server does not know the workout yet; the reload shows it from the phone.
  await page.reload();
  await expect(trapBar).toContainText("3/3");

  await page.unroute(blocked);
  await page.getByRole("button", { name: "Ponów zapis" }).click();
  await expect(page.getByLabel("Zapisano")).toBeVisible();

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
});
