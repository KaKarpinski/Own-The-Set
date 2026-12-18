import { expect, type Page } from "@playwright/test";

/** The trainer builds and activates a one-day plan: trap bar (70 kg), a superset and a plank. */
export async function buildActivePlan(page: Page) {
  await page.goto("/trainer/plans/new");
  await page.getByRole("textbox", { name: "Nazwa planu" }).fill("Blok treningowy");
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Tygodnie: mniej" }).click();
    await page.getByRole("button", { name: "Dni w tygodniu: mniej" }).click();
  }
  await page.getByRole("button", { name: "Utwórz plan" }).click();
  await expect(page.getByRole("heading", { name: "Blok treningowy" })).toBeVisible();

  await page.getByRole("link", { name: "Edytuj dzień A" }).click();
  await page.getByRole("button", { name: "Dodaj ćwiczenia" }).click();
  const picker = page.getByRole("dialog", { name: "Dodaj ćwiczenia" });
  const search = picker.getByRole("searchbox", { name: "Szukaj ćwiczenia" });
  for (const [query, name] of [
    ["trap bar", "Martwy ciąg trap bar"],
    ["wyprost przedramion", "Wyprost przedramion siedząc"],
    ["uginanie przedramion", "Uginanie przedramion siedząc"],
    ["plank bokiem", "Plank bokiem"],
  ]) {
    await search.fill(query);
    await picker.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  }
  await picker.getByRole("button", { name: "Dodaj (4)" }).click();

  await page.getByRole("button", { name: "Edytuj receptę: Martwy ciąg trap bar" }).click();
  const sheet = page.getByRole("dialog", { name: "Recepta: Martwy ciąg trap bar" });
  await sheet.getByRole("textbox", { name: "Ciężar startowy (kg)" }).fill("70");
  await sheet.getByRole("textbox", { name: "Uwagi do planu" }).fill("W tym tygodniu bez pasa.");
  await sheet.getByRole("button", { name: "Gotowe" }).click();

  await page.getByRole("button", { name: "Do superserii: Wyprost przedramion siedząc" }).click();
  await page.getByRole("button", { name: "Do superserii: Uginanie przedramion siedząc" }).click();
  await page.getByRole("button", { name: "Połącz w superserię (2)" }).click();
  await page.getByRole("button", { name: "Zapisz dzień" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();

  await page.getByRole("link", { name: "Blok treningowy" }).click();
  await page.getByText("Ustawienia planu").click();
  await page.getByRole("group", { name: "Status" }).getByText("Aktywny").click();
  await page.getByRole("button", { name: "Zapisz ustawienia" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano." })).toBeVisible();
}
