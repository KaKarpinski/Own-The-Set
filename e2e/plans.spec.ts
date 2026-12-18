import { expect, test } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";

test("trainer creates a 2 × 2 plan for an athlete and activates it", async ({ browser }) => {
  const { trainer: page, athlete, athleteName } = await trainerWithAthlete(browser, "plans");

  await page.goto("/trainer");
  await page.getByRole("link", { name: /Plany treningowe/ }).click();
  await expect(page).toHaveURL(/\/trainer\/plans$/);
  await expect(page.getByText("Nie masz jeszcze planów.")).toBeVisible();

  await page.getByRole("link", { name: "Nowy plan" }).click();
  await expect(page).toHaveURL(/\/trainer\/plans\/new$/);

  // A blank name is rejected; the other fields keep their values.
  await page.getByRole("button", { name: "Tygodnie: mniej" }).click();
  await page.getByRole("button", { name: "Tygodnie: mniej" }).click();
  await page.getByRole("button", { name: "Utwórz plan" }).click();
  await expect(page.getByText("Podaj nazwę planu.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Tygodnie" })).toHaveValue("2");

  await page.getByRole("textbox", { name: "Nazwa planu" }).fill("Blok testowy");
  await expect(page.getByRole("combobox", { name: "Podopieczny" })).toContainText(athleteName);
  await page.getByRole("button", { name: "Dni w tygodniu: mniej" }).click();
  await page.getByRole("button", { name: "Dni w tygodniu: mniej" }).click();
  await expect(page.getByText("Dni: A, B.")).toBeVisible();
  await page.getByRole("button", { name: "Utwórz plan" }).click();

  // The plan view: draft, two weeks, days A and B without exercises.
  await expect(page).toHaveURL(/\/trainer\/plans\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Blok testowy" })).toBeVisible();
  await expect(page.getByText("Podopieczny jeszcze go nie widzi.")).toBeVisible();
  const weeks = page.getByRole("navigation", { name: "Tygodnie planu" });
  await expect(weeks.getByRole("link")).toHaveCount(2);
  await expect(weeks.getByRole("link", { name: "Tydzień 1" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const days = page.getByTestId("week-days");
  await expect(days.getByRole("heading")).toHaveText(["Dzień A", "Dzień B"]);
  await expect(days.getByText("0 ćwiczeń")).toHaveCount(2);

  await weeks.getByRole("link", { name: "Tydzień 2" }).click();
  await expect(page).toHaveURL(/\?week=2$/);
  await expect(weeks.getByRole("link", { name: "Tydzień 2" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Activate the plan in the settings.
  await page.getByText("Ustawienia planu").click();
  await page.getByRole("group", { name: "Status" }).getByText("Aktywny").click();
  await expect(page.getByText("Podopieczny widzi plan i trenuje według niego.")).toBeVisible();
  await page.getByRole("button", { name: "Zapisz ustawienia" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano." })).toBeVisible();
  await expect(page.getByText("Podopieczny jeszcze go nie widzi.")).toHaveCount(0);

  await page.getByRole("link", { name: "Plany treningowe" }).click();
  const row = page.getByTestId("plan-list").getByRole("link", { name: /Blok testowy/ });
  await expect(row).toContainText(`${athleteName} · 2 tygodnie`);
  await expect(row).toContainText("Aktywny");

  // A second plan is prepared as a draft; activating it archives the first one.
  await page.getByRole("link", { name: "Nowy plan" }).click();
  await page.getByRole("textbox", { name: "Nazwa planu" }).fill("Blok drugi");
  await page.getByRole("button", { name: "Utwórz plan" }).click();
  await expect(page.getByRole("heading", { name: "Blok drugi" })).toBeVisible();
  await page.getByText("Ustawienia planu").click();
  await page.getByRole("group", { name: "Status" }).getByText("Aktywny").click();
  await expect(
    page.getByText("Plan „Blok testowy” tego podopiecznego zostanie zarchiwizowany."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Zapisz ustawienia" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano." })).toBeVisible();

  await page.getByRole("link", { name: "Plany treningowe" }).click();
  const list = page.getByTestId("plan-list");
  await expect(list.getByRole("link", { name: /Blok drugi/ })).toContainText("Aktywny");
  await expect(list.getByRole("link", { name: /Blok testowy/ })).toContainText("Zarchiwizowany");

  // The athlete cannot open the trainer's plan pages.
  await athlete.goto("/trainer/plans");
  await expect(athlete).toHaveURL(/\/app$/);
});
