import { expect, test } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";
import { buildActivePlan } from "./helpers/plans";

test("athlete goes through a whole day: suggestions, RIR, warm-up, note, substitute, skip, finish", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const { trainer, athlete: page } = await trainerWithAthlete(browser, "workout");
  await buildActivePlan(trainer);

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Blok treningowy" })).toBeVisible();
  const day = page.getByRole("listitem", { name: "Dzień A" });
  await expect(day).toContainText("Następny · 4 ćwiczenia");
  await day.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();

  await expect(page).toHaveURL(/\/app\/workouts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Tydzień 1 · Dzień A" })).toBeVisible();
  await expect(page.getByText("Teraz: Martwy ciąg trap bar · seria 1 · 70 kg × 8")).toBeVisible();

  const trapBar = page.getByRole("article", { name: "Martwy ciąg trap bar" });
  const where = (set: string) => `seria ${set}, Martwy ciąg trap bar`;
  await expect(trapBar).toContainText("Trap bar · 3 serie · 8–12 powt. · RIR 2 · przerwa 120 s");
  await expect(
    trapBar.getByRole("textbox", { name: `Ciężar w kg, ${where("1")}` }),
  ).toHaveAttribute("placeholder", "70");

  // Warm-up: typed values, does not count as a set.
  await trapBar.getByRole("button", { name: "Dodaj rozgrzewkę: Martwy ciąg trap bar" }).click();
  await trapBar.getByRole("button", { name: `Zalicz: ${where("R1")}` }).click();
  await expect(trapBar.getByText("Wpisz liczbę powtórzeń.")).toBeVisible();
  await trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("R1")}` }).fill("10");
  await trapBar.getByRole("textbox", { name: `Ciężar w kg, ${where("R1")}` }).fill("40");
  await trapBar.getByRole("button", { name: `Zalicz: ${where("R1")}` }).click();
  await expect(page.getByRole("button", { name: /Zakończ trening · 0\/\d+ serii/ })).toBeVisible();

  // Set 1: the suggestion as it is, then RIR with one tap.
  await trapBar.getByRole("button", { name: `Zalicz: ${where("1")}` }).click();
  await trapBar
    .getByRole("group", { name: `Ile powtórzeń w zapasie (RIR), ${where("1")}` })
    .getByRole("button", { name: "RIR 2" })
    .click();

  // Set 2: fewer reps than suggested → the engine lowers the weight for set 3.
  // Typing replaces the suggested value instead of appending to it.
  const reps2 = trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("2")}` });
  await reps2.pressSequentially("6");
  await expect(reps2).toHaveValue("6");
  await expect(trapBar.getByRole("textbox", { name: `Ciężar w kg, ${where("2")}` })).toHaveValue(
    "70",
  );
  await trapBar.getByRole("button", { name: `Zalicz: ${where("2")}` }).click();
  await trapBar
    .getByRole("group", { name: `Ile powtórzeń w zapasie (RIR), ${where("2")}` })
    .getByRole("button", { name: "RIR 2" })
    .click();
  await expect(trapBar).toContainText(
    "Podpowiedź: 6 powt. przy RIR 2, poniżej zakresu 8–12: zmniejsz do 65 kg",
  );
  await expect(
    trapBar.getByRole("textbox", { name: `Ciężar w kg, ${where("3")}` }),
  ).toHaveAttribute("placeholder", "65");
  await trapBar.getByRole("button", { name: `Zalicz: ${where("3")}` }).click();
  await expect(trapBar).toContainText("3/3");

  // A note for the trainer, with the trainer's plan note shown.
  await trapBar.getByRole("button", { name: "Notatki: Martwy ciąg trap bar" }).click();
  const notes = page.getByRole("dialog", { name: "Notatki: Martwy ciąg trap bar" });
  await expect(notes).toContainText("Do tego planu: W tym tygodniu bez pasa.");
  await notes
    .getByRole("textbox", { name: "Twoja notatka (zobaczy ją trener)" })
    .fill("ból w prawym ramieniu");
  await notes.getByRole("button", { name: "Gotowe" }).click();

  // The superset: substitute the first exercise, skip the second.
  const superset = page.getByRole("region", { name: "Superseria A" });
  await expect(superset).toContainText("A1 → A2");
  await superset.getByRole("button", { name: "Więcej: Wyprost przedramion siedząc" }).click();
  await page.getByRole("button", { name: /Zamień ćwiczenie/ }).click();
  const substitute = page.getByRole("dialog", { name: "Zamień: Wyprost przedramion siedząc" });
  await substitute.getByRole("searchbox", { name: "Szukaj ćwiczenia" }).fill("wiosłowanie hantlem");
  await substitute.getByRole("button", { name: /Wiosłowanie hantlem w opadzie/ }).click();
  const row = page.getByRole("article", { name: "Wiosłowanie hantlem w opadzie" });
  await expect(row).toContainText("Zamiast: Wyprost przedramion siedząc");
  const rowWhere = "seria 1, Wiosłowanie hantlem w opadzie";
  await row.getByRole("textbox", { name: `Powtórzenia, ${rowWhere}` }).fill("10");
  await row.getByRole("textbox", { name: `Ciężar w kg, ${rowWhere}` }).fill("22,5");
  await row.getByRole("button", { name: `Zalicz: ${rowWhere}` }).click();

  await superset.getByRole("button", { name: "Więcej: Uginanie przedramion siedząc" }).click();
  await page.getByRole("button", { name: /Pomiń ćwiczenie/ }).click();
  await expect(page.getByRole("article", { name: "Uginanie przedramion siedząc" })).toContainText(
    "Pominięte",
  );

  // Plank: the prescribed time is suggested.
  const plank = page.getByRole("article", { name: "Plank bokiem" });
  await expect(
    plank.getByRole("textbox", { name: "Czas w sekundach, seria 1, Plank bokiem" }),
  ).toHaveAttribute("placeholder", "30");
  await plank.getByRole("button", { name: "Zalicz: seria 1, Plank bokiem" }).click();

  // After a reload everything comes back from the database.
  await expect(page.getByLabel("Zapisano")).toBeVisible();
  await page.reload();
  await expect(trapBar).toContainText("3/3");
  await expect(trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("2")}` })).toHaveValue(
    "6",
  );
  await expect(
    trapBar
      .getByRole("group", { name: `Ile powtórzeń w zapasie (RIR), ${where("2")}` })
      .getByRole("button", { name: "RIR 2" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("article", { name: "Wiosłowanie hantlem w opadzie" })).toContainText(
    "Zamiast: Wyprost przedramion siedząc",
  );
  await expect(page.getByRole("article", { name: "Uginanie przedramion siedząc" })).toContainText(
    "Pominięte",
  );

  // Finish: 5 of 9 sets (trap bar 3, rows 1 of 3, plank 1 of 3; the skipped exercise is out).
  await page.getByRole("button", { name: "Zakończ trening · 5/9 serii" }).click();
  const finish = page.getByRole("dialog", { name: "Zakończyć trening?" });
  await finish.getByRole("button", { name: "Zakończ" }).click();
  await expect(page.getByText("TRENING ZAKOŃCZONY")).toBeVisible();
  await expect(page.getByText("Zaliczone serie: 5 z 9")).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Martwy ciąg trap bar" }),
  ).toContainText("70 × 8, 70 × 6, 65 × 8");

  await page.getByRole("link", { name: "Wróć do strony głównej" }).click();
  await expect(page.getByRole("listitem", { name: "Dzień A" })).toContainText("Zrobiony");
});
