import { expect, test, type Page } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";

async function createPlan(page: Page, name: string) {
  await page.goto("/trainer/plans/new");
  await page.getByRole("textbox", { name: "Nazwa planu" }).fill(name);
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Tygodnie: mniej" }).click();
    await page.getByRole("button", { name: "Dni w tygodniu: mniej" }).click();
  }
  await page.getByRole("button", { name: "Utwórz plan" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function editPrescription(page: Page, exercise: string, fields: Record<string, string>) {
  await page.getByRole("button", { name: `Edytuj receptę: ${exercise}` }).click();
  const sheet = page.getByRole("dialog", { name: `Recepta: ${exercise}` });
  for (const [label, value] of Object.entries(fields)) {
    await sheet.getByRole("textbox", { name: label, exact: true }).fill(value);
  }
  await sheet.getByRole("button", { name: "Gotowe" }).click();
  await expect(sheet).toHaveCount(0);
}

test("trainer builds a day: exercises, prescriptions, superset, order, save", async ({
  browser,
}) => {
  const { trainer: page } = await trainerWithAthlete(browser, "day");
  await createPlan(page, "Blok dnia");
  await page.getByRole("link", { name: "Edytuj dzień A" }).click();
  await expect(page.getByRole("heading", { name: "Dzień A" })).toBeVisible();
  await expect(page.getByText("Ten dzień nie ma jeszcze ćwiczeń.")).toBeVisible();

  // Pick five exercises from the library in one go.
  await page.getByRole("button", { name: "Dodaj ćwiczenia" }).click();
  const picker = page.getByRole("dialog", { name: "Dodaj ćwiczenia" });
  const search = picker.getByRole("searchbox", { name: "Szukaj ćwiczenia" });
  for (const [query, name] of [
    ["trap bar", "Martwy ciąg trap bar"],
    ["hack", "Przysiad na maszynie hack"],
    ["wyprost przedramion", "Wyprost przedramion siedząc"],
    ["uginanie przedramion", "Uginanie przedramion siedząc"],
    ["plank bokiem", "Plank bokiem"],
  ]) {
    await search.fill(query);
    await picker.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  }
  await picker.getByRole("button", { name: "Dodaj (5)" }).click();
  await expect(picker).toHaveCount(0);

  const items = page.getByTestId("day-items");
  await expect(items.getByTestId("prescription")).toHaveCount(5);

  // Prescriptions; a wrong tempo is caught in the sheet.
  await page.getByRole("button", { name: "Edytuj receptę: Martwy ciąg trap bar" }).click();
  const sheet = page.getByRole("dialog", { name: "Recepta: Martwy ciąg trap bar" });
  await sheet.getByRole("textbox", { name: "Tempo" }).fill("31");
  await sheet.getByRole("button", { name: "Gotowe" }).click();
  await expect(sheet.getByText("Tempo to 3–4 cyfry")).toBeVisible();
  await sheet.getByRole("button", { name: "Zamknij" }).click();

  await editPrescription(page, "Martwy ciąg trap bar", {
    Serie: "4",
    Tempo: "3121",
    "Ciężar startowy (kg)": "70",
  });
  await editPrescription(page, "Przysiad na maszynie hack", {
    Serie: "4",
    "Powtórzenia od": "10",
    Tempo: "3111",
  });
  await editPrescription(page, "Wyprost przedramion siedząc", {
    "RIR od": "3",
    "Przerwa (s)": "",
  });
  // A timed exercise asks for a duration and has no weight field.
  await page.getByRole("button", { name: "Edytuj receptę: Plank bokiem" }).click();
  const plank = page.getByRole("dialog", { name: "Recepta: Plank bokiem" });
  await expect(plank.getByRole("textbox", { name: "Czas serii (s)" })).toHaveValue("30");
  await expect(plank.getByRole("textbox", { name: /Ciężar/ })).toHaveCount(0);
  await plank.getByRole("textbox", { name: "Przerwa (s)" }).fill("30");
  await plank.getByRole("button", { name: "Gotowe" }).click();

  // Superset of the two arm exercises.
  await page.getByRole("button", { name: "Do superserii: Wyprost przedramion siedząc" }).click();
  await page.getByRole("button", { name: "Do superserii: Uginanie przedramion siedząc" }).click();
  await page.getByRole("button", { name: "Połącz w superserię (2)" }).click();
  await expect(page.getByRole("heading", { name: "Superseria A" })).toBeVisible();

  // Order: move the hack squat up and back down.
  await page.getByRole("button", { name: "Przesuń wyżej: Przysiad na maszynie hack" }).click();
  await expect(items.getByRole("button", { name: /^Edytuj receptę/ }).first()).toHaveAccessibleName(
    "Edytuj receptę: Przysiad na maszynie hack",
  );
  await page.getByRole("button", { name: "Przesuń niżej: Przysiad na maszynie hack" }).click();

  const expected = [
    "4 × 8–12 · RIR 2 · 120 s · tempo 3121 · 70 kg",
    "4 × 10–12 · RIR 2 · 120 s · tempo 3111",
    "3 × 8–12 · RIR 3",
    "3 × 8–12 · RIR 2 · 120 s",
    "3 × 30 s · 30 s",
  ];
  await expect(items.getByTestId("prescription")).toHaveText(expected);

  await page.getByRole("button", { name: "Zapisz dzień" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();

  // After a reload everything is still there, in order, with the superset.
  await page.reload();
  await expect(items.getByTestId("prescription")).toHaveText(expected);
  await expect(page.getByRole("heading", { name: "Superseria A" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zapisano" })).toBeDisabled();

  // Removing an exercise and saving again.
  await page.getByRole("button", { name: "Usuń z dnia: Plank bokiem" }).click();
  await page.getByRole("button", { name: "Zapisz dzień" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();

  // The plan view shows the day.
  await page.getByRole("link", { name: "Blok dnia" }).click();
  const days = page.getByTestId("week-days");
  await expect(days.getByText("4 ćwiczenia")).toBeVisible();
  await expect(days.getByText("A2", { exact: true })).toBeVisible();
  await expect(days.getByText("4 × 8–12 · RIR 2 · 120 s · tempo 3121 · 70 kg")).toBeVisible();
});

test("trainer sets an exercise's progression rule for the whole plan", async ({ browser }) => {
  const { trainer: page } = await trainerWithAthlete(browser, "day-progression");

  // An own rule: reps below the range → −5 kg, at the top → +1 step.
  await page.goto("/trainer/rules/new");
  await page.getByRole("textbox", { name: "Nazwa reguły" }).fill("Siłowa");
  await page.getByRole("button", { name: "Dodaj warunek" }).click();
  await page.getByRole("button", { name: "Zapisz regułę" }).click();
  await expect(page).toHaveURL(/\/trainer\/rules$/);

  // A plan with one week and two days.
  await page.goto("/trainer/plans/new");
  await page.getByRole("textbox", { name: "Nazwa planu" }).fill("Blok progresji");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Tygodnie: mniej" }).click();
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Dni w tygodniu: mniej" }).click();
  }
  await page.getByRole("button", { name: "Utwórz plan" }).click();
  await expect(page.getByRole("heading", { name: "Blok progresji" })).toBeVisible();

  const addExercises = async (pairs: [string, string][]) => {
    await page.getByRole("button", { name: "Dodaj ćwiczenia" }).click();
    const picker = page.getByRole("dialog", { name: "Dodaj ćwiczenia" });
    for (const [query, name] of pairs) {
      await picker.getByRole("searchbox", { name: "Szukaj ćwiczenia" }).fill(query);
      await picker.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    }
    await picker.getByRole("button", { name: `Dodaj (${pairs.length})` }).click();
  };

  await page.getByRole("link", { name: "Edytuj dzień A" }).click();
  await addExercises([
    ["trap bar", "Martwy ciąg trap bar"],
    ["plank bokiem", "Plank bokiem"],
  ]);

  // An exercise without a weight has no progression.
  await page.getByRole("button", { name: "Edytuj receptę: Plank bokiem" }).click();
  const plank = page.getByRole("dialog", { name: "Recepta: Plank bokiem" });
  await expect(plank.getByRole("group", { name: "Progresja" })).toHaveCount(0);
  await plank.getByRole("button", { name: "Zamknij" }).click();

  await page.getByRole("button", { name: "Edytuj receptę: Martwy ciąg trap bar" }).click();
  const sheet = page.getByRole("dialog", { name: "Recepta: Martwy ciąg trap bar" });
  const progression = sheet.getByRole("group", { name: "Progresja" });
  await expect(progression).toContainText("Dotyczy tego ćwiczenia we wszystkich dniach planu.");
  const rule = progression.getByRole("combobox", { name: "Reguła" });
  await expect(rule.locator("option:checked")).toHaveText("Domyślna (e1RM-autoreg)");
  await expect(progression.getByRole("textbox", { name: "Dokładaj o" })).toHaveCount(0);

  await rule.selectOption({ label: "Siłowa" });
  const increase = progression.getByRole("textbox", { name: "Dokładaj o" });
  const decrease = progression.getByRole("textbox", { name: "Odejmuj o" });
  await expect(increase).toHaveAttribute("placeholder", "1");
  await expect(progression.getByRole("combobox", { name: "Dokładaj o: jednostka" })).toHaveValue(
    "step",
  );
  await expect(progression).toContainText("Puste pole: z reguły (5 kg).");
  await increase.fill("1,5");
  await decrease.fill("2,5");
  await sheet.getByRole("button", { name: "Gotowe" }).click();
  await expect(progression).toContainText("Liczba skoków musi być całkowita.");
  await increase.fill("2");
  await sheet.getByRole("button", { name: "Gotowe" }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Zapisz dzień" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();

  // Day B: the same exercise already has the plan's setting.
  await page.getByRole("link", { name: "Blok progresji" }).click();
  await page.getByRole("link", { name: "Edytuj dzień B" }).click();
  await addExercises([["trap bar", "Martwy ciąg trap bar"]]);
  await page.getByRole("button", { name: "Edytuj receptę: Martwy ciąg trap bar" }).click();
  const other = page
    .getByRole("dialog", { name: "Recepta: Martwy ciąg trap bar" })
    .getByRole("group", { name: "Progresja" });
  await expect(
    other.getByRole("combobox", { name: "Reguła" }).locator("option:checked"),
  ).toHaveText("Siłowa");
  await expect(other.getByRole("textbox", { name: "Dokładaj o" })).toHaveValue("2");
  await expect(other.getByRole("textbox", { name: "Odejmuj o" })).toHaveValue("2,5");
});
