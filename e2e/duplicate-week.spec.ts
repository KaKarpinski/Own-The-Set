import { expect, test } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";

test("week 1 duplicated as the next week keeps exercises, prescriptions and supersets", async ({
  browser,
}) => {
  const { trainer: page } = await trainerWithAthlete(browser, "dup");

  // A one-week, one-day plan.
  await page.goto("/trainer/plans/new");
  await page.getByRole("textbox", { name: "Nazwa planu" }).fill("Blok kopii");
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Tygodnie: mniej" }).click();
    await page.getByRole("button", { name: "Dni w tygodniu: mniej" }).click();
  }
  await page.getByRole("button", { name: "Utwórz plan" }).click();
  await expect(page.getByRole("heading", { name: "Blok kopii" })).toBeVisible();

  // Day A: one exercise plus a superset of two.
  await page.getByRole("link", { name: "Edytuj dzień A" }).click();
  await page.getByRole("button", { name: "Dodaj ćwiczenia" }).click();
  const picker = page.getByRole("dialog", { name: "Dodaj ćwiczenia" });
  for (const [query, name] of [
    ["trap bar", "Martwy ciąg trap bar"],
    ["wyprost przedramion", "Wyprost przedramion siedząc"],
    ["uginanie przedramion", "Uginanie przedramion siedząc"],
  ]) {
    await picker.getByRole("searchbox", { name: "Szukaj ćwiczenia" }).fill(query);
    await picker.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  }
  await picker.getByRole("button", { name: "Dodaj (3)" }).click();
  await page.getByRole("button", { name: "Edytuj receptę: Martwy ciąg trap bar" }).click();
  const sheet = page.getByRole("dialog", { name: "Recepta: Martwy ciąg trap bar" });
  await sheet.getByRole("textbox", { name: "Ciężar startowy (kg)" }).fill("70");
  await sheet.getByRole("button", { name: "Gotowe" }).click();
  await page.getByRole("button", { name: "Do superserii: Wyprost przedramion siedząc" }).click();
  await page.getByRole("button", { name: "Do superserii: Uginanie przedramion siedząc" }).click();
  await page.getByRole("button", { name: "Połącz w superserię (2)" }).click();
  await page.getByRole("button", { name: "Zapisz dzień" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();

  await page.getByRole("link", { name: "Blok kopii" }).click();
  const days = page.getByTestId("week-days");
  await expect(days).toContainText("70 kg");
  const week1 = (await days.getByRole("listitem").allTextContents()).map((t) => t.trim());

  await page.getByRole("button", { name: "Duplikuj tydzień 1" }).click();
  await expect(page).toHaveURL(/\?week=2$/);
  const weeks = page.getByRole("navigation", { name: "Tygodnie planu" });
  await expect(weeks.getByRole("link")).toHaveCount(2);
  await expect(weeks.getByRole("link", { name: "Tydzień 2" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(days.getByRole("listitem")).toHaveText(week1);
  await expect(days.getByText("A2", { exact: true })).toBeVisible();

  // The copy is edited on its own; week 1 stays as it was.
  await page.getByRole("link", { name: "Edytuj dzień A" }).click();
  await expect(page.getByText("Tydzień 2 · Blok kopii")).toBeVisible();
  await page.getByRole("button", { name: "Usuń z dnia: Martwy ciąg trap bar" }).click();
  await page.getByRole("button", { name: "Zapisz dzień" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
  await page.goto(new URL(page.url()).pathname.replace(/\/days\/.*$/, "?week=1"));
  await expect(days.getByRole("listitem")).toHaveText(week1);
});
