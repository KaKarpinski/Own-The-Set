import { expect, test } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";
import { buildActivePlan } from "./helpers/plans";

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
