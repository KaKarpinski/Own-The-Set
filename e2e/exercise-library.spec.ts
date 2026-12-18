import { expect, test, type Page } from "@playwright/test";
import { signInWithEmailCode, uniqueEmail } from "./helpers/auth";

async function signUpAs(page: Page, role: "Trenerem" | "Podopiecznym", prefix: string) {
  await page.goto("/login");
  await signInWithEmailCode(page, uniqueEmail(prefix));
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: new RegExp(role) }).click();
}

test("trainer browses, searches and filters the exercise library", async ({ page }) => {
  await signUpAs(page, "Trenerem", "library-trainer");
  await expect(page).toHaveURL(/\/trainer$/);

  await page.getByRole("link", { name: /Biblioteka ćwiczeń/ }).click();
  await expect(page).toHaveURL(/\/trainer\/exercises$/);
  await expect(page.getByRole("heading", { name: "Biblioteka ćwiczeń" })).toBeVisible();

  const list = page.getByTestId("exercise-list");
  await expect(list.getByText("Przysiad ze sztangą", { exact: true })).toBeVisible();

  // Search by an alias, without Polish letters.
  const search = page.getByRole("searchbox", { name: "Szukaj ćwiczenia" });
  await search.fill("deadlift");
  await expect(list.getByText("Martwy ciąg trap bar", { exact: true })).toBeVisible();
  await expect(list.getByText("Przysiad ze sztangą", { exact: true })).toHaveCount(0);
  await search.fill("");

  // Filter by equipment, then remove the filter chip.
  await page.getByRole("button", { name: "Sprzęt" }).click();
  await page
    .getByRole("group", { name: "Sprzęt" })
    .getByRole("button", { name: "Trap bar", exact: true })
    .click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("Martwy ciąg trap bar", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Usuń filtr: Trap bar" }).click();
  await expect(list.getByText("Przysiad ze sztangą", { exact: true })).toBeVisible();

  // No match shows the empty state with a reset.
  await search.fill("xyz-nie-ma");
  await expect(page.getByText("Brak ćwiczeń dla tych filtrów.")).toBeVisible();
  await page.getByRole("button", { name: "Wyczyść filtry" }).click();
  await expect(search).toHaveValue("");
});

test("an athlete cannot open the exercise library", async ({ page }) => {
  await signUpAs(page, "Podopiecznym", "library-athlete");
  await expect(page).toHaveURL(/\/app$/);

  await page.goto("/trainer/exercises");
  await expect(page).toHaveURL(/\/app$/);
});
