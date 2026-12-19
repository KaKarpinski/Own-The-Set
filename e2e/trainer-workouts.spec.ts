import { expect, test } from "@playwright/test";
import { signUpAs, trainerWithAthlete } from "./helpers/auth";
import { buildActivePlan } from "./helpers/plans";

test("trainer reads the athlete's workout: sets, suggestions, notes, substitute and skip", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { trainer, athlete: page, athleteName } = await trainerWithAthlete(browser, "review");
  await buildActivePlan(trainer);

  // The athlete starts day A: a warm-up and the first working set.
  await page.goto("/app");
  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  const trapBar = page.getByRole("article", { name: "Martwy ciąg trap bar" });
  const where = (set: string) => `seria ${set}, Martwy ciąg trap bar`;
  await trapBar.getByRole("button", { name: "Dodaj rozgrzewkę: Martwy ciąg trap bar" }).click();
  await trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("R1")}` }).fill("10");
  await trapBar.getByRole("textbox", { name: `Ciężar w kg, ${where("R1")}` }).fill("40");
  await trapBar.getByRole("button", { name: `Zalicz: ${where("R1")}` }).click();
  await trapBar.getByRole("button", { name: `Zalicz: ${where("1")}` }).click();
  await trapBar
    .getByRole("group", { name: `Ile powtórzeń w zapasie (RIR), ${where("1")}` })
    .getByRole("button", { name: "RIR 2" })
    .click();
  await expect(page.getByLabel("Zapisano")).toBeVisible();

  // The trainer already sees the workout in progress.
  await trainer.goto("/trainer");
  await trainer.getByTestId("athlete-list").getByRole("link", { name: athleteName }).click();
  await expect(trainer.getByRole("heading", { name: athleteName })).toBeVisible();
  const workouts = trainer.getByRole("list", { name: "Treningi podopiecznego" });
  await expect(workouts.getByRole("link")).toHaveCount(1);
  await expect(workouts.getByRole("link")).toContainText("W trakcie");
  await expect(workouts.getByRole("link")).toContainText("1 seria robocza");

  // The athlete changes the suggestion, leaves a note, substitutes, skips and finishes.
  await trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("2")}` }).fill("6");
  await trapBar.getByRole("button", { name: `Zalicz: ${where("2")}` }).click();
  await trapBar.getByRole("button", { name: "Notatki: Martwy ciąg trap bar" }).click();
  const notes = page.getByRole("dialog", { name: "Notatki: Martwy ciąg trap bar" });
  await notes
    .getByRole("textbox", { name: "Twoja notatka (zobaczy ją trener)" })
    .fill("ból w prawym ramieniu");
  await notes.getByRole("button", { name: "Gotowe" }).click();

  const superset = page.getByRole("region", { name: "Superseria A" });
  await superset.getByRole("button", { name: "Więcej: Wyprost przedramion siedząc" }).click();
  await page.getByRole("button", { name: /Zamień ćwiczenie/ }).click();
  const substitute = page.getByRole("dialog", { name: "Zamień: Wyprost przedramion siedząc" });
  await substitute.getByRole("searchbox", { name: "Szukaj ćwiczenia" }).fill("wiosłowanie hantlem");
  await substitute.getByRole("button", { name: /Wiosłowanie hantlem w opadzie/ }).click();
  await superset.getByRole("button", { name: "Więcej: Uginanie przedramion siedząc" }).click();
  await page.getByRole("button", { name: /Pomiń ćwiczenie/ }).click();

  await page.getByRole("button", { name: /Zakończ trening/ }).click();
  await page
    .getByRole("dialog", { name: "Zakończyć trening?" })
    .getByRole("button", { name: "Zakończ" })
    .click();
  await expect(page.getByText("TRENING ZAKOŃCZONY")).toBeVisible();
  await page.getByRole("link", { name: "Wróć do strony głównej" }).click();
  await expect(page.getByRole("listitem", { name: "Dzień A" })).toContainText("Zrobiony");

  // The list shows it finished, with a note.
  await trainer.reload();
  const finished = workouts.getByRole("link");
  await expect(finished).toContainText("Tydzień 1 · Dzień A");
  await expect(finished).toContainText("Zakończony");
  await expect(finished).toContainText("2 serie robocze");
  await expect(finished).toContainText("Notatka");

  // The details: sets with the suggestion outcome, the note, the substitute and the skip.
  await finished.click();
  await expect(trainer.getByRole("heading", { name: "Tydzień 1 · Dzień A" })).toBeVisible();
  const trapBarReview = trainer.getByRole("article", { name: "Martwy ciąg trap bar" });
  await expect(trapBarReview).toContainText("Trap bar · 3 serie · 8–12 powt. · RIR 2");
  await expect(trapBarReview).toContainText("Notatka podopiecznego");
  await expect(trapBarReview).toContainText("ból w prawym ramieniu");
  const sets = trapBarReview.getByRole("table", { name: "Serie: Martwy ciąg trap bar" });
  await expect(sets.getByRole("row", { name: /^R1/ })).toContainText("40 kg × 10");
  const set1 = sets.getByRole("row", { name: /^1 / });
  await expect(set1).toContainText("70 kg × 8");
  await expect(set1).toContainText("2");
  await expect(set1).toContainText("Przyjęta");
  const set2 = sets.getByRole("row", { name: /^2 / });
  await expect(set2).toContainText("70 kg × 6");
  await expect(set2).toContainText("Zmieniona");
  await expect(set2).toContainText("sugerowano 70 kg × 8");

  await expect(
    trainer.getByRole("article", { name: "Wiosłowanie hantlem w opadzie" }),
  ).toContainText("Zamiennik, zamiast: Wyprost przedramion siedząc");
  await expect(
    trainer.getByRole("article", { name: "Uginanie przedramion siedząc" }),
  ).toContainText("Pominięte");

  // Another trainer cannot open this athlete or the workout.
  const athleteUrl = new URL(trainer.url()).pathname.replace(/\/workouts\/.*$/, "");
  const workoutUrl = new URL(trainer.url()).pathname;
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signUpAs(other, "Trenerem", "review-other");
  for (const path of [athleteUrl, workoutUrl]) {
    await other.goto(path);
    await expect(other.getByText("This page could not be found.")).toBeVisible();
  }
});
