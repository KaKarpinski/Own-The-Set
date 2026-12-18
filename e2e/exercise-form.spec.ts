import { expect, test } from "@playwright/test";
import { signUpAs } from "./helpers/auth";

test("trainer adds, edits and archives an own exercise", async ({ page }) => {
  await signUpAs(page, "Trenerem", "form-trainer");
  await page.goto("/trainer/exercises");
  await page.getByRole("link", { name: "Dodaj własne ćwiczenie" }).click();
  await expect(page).toHaveURL(/\/trainer\/exercises\/new$/);

  // Empty name is rejected with a field message.
  await page.getByRole("button", { name: "Zapisz ćwiczenie" }).click();
  await expect(page.getByText("Podaj nazwę ćwiczenia.")).toBeVisible();

  // Copy the fields from a base exercise, then change the name and add a muscle group.
  await page
    .getByRole("combobox", { name: "Skopiuj z ćwiczenia" })
    .selectOption({ label: "Wiosłowanie hantlem w opadzie" });
  await expect(page.getByRole("combobox", { name: "Sprzęt" })).toHaveValue(/.+/);
  await expect(page.getByRole("radio", { name: "ciężar na rękę" })).toBeChecked();
  await page
    .getByRole("textbox", { name: "Nazwa ćwiczenia" })
    .fill("Wiosłowanie jednorącz na ławce");
  await page.getByRole("textbox", { name: "Nowa partia mięśniowa" }).fill("Przedramiona");
  await page.getByRole("button", { name: "Dodaj partię" }).click();
  await expect(page.getByRole("button", { name: "przedramiona", pressed: true })).toBeVisible();
  await page.getByRole("button", { name: "Zapisz ćwiczenie" }).click();

  await expect(page).toHaveURL(/\/trainer\/exercises$/);
  const search = page.getByRole("searchbox", { name: "Szukaj ćwiczenia" });
  await search.fill("jednorącz na ławce");
  const row = page.getByRole("link", { name: /Wiosłowanie jednorącz na ławce/ });
  await expect(row).toContainText("Hantle · ciężar na rękę · jednostronne");
  await expect(row).toContainText("Własne");

  // Edit: change the load type and turn off "unilateral".
  await row.click();
  await expect(page.getByRole("heading", { name: "Edytuj ćwiczenie" })).toBeVisible();
  await page
    .getByRole("radiogroup", { name: "Typ obciążenia" })
    .getByText("ciężar", { exact: true })
    .click();
  await expect(page.getByRole("radio", { name: "ciężar", exact: true })).toBeChecked();
  await page.getByRole("switch", { name: /Jednostronne/ }).uncheck();
  await page.getByRole("button", { name: "Zapisz ćwiczenie" }).click();
  await expect(page).toHaveURL(/\/trainer\/exercises$/);
  await search.fill("jednorącz na ławce");
  await expect(row).toContainText("Hantle · ciężar");
  await expect(row).not.toContainText("jednostronne");

  // Archive: it disappears from the library.
  await row.click();
  await page.getByRole("button", { name: "Archiwizuj ćwiczenie" }).click();
  await page.getByRole("button", { name: "Tak, archiwizuj" }).click();
  await expect(page).toHaveURL(/\/trainer\/exercises$/);
  await search.fill("jednorącz na ławce");
  await expect(page.getByText("Brak ćwiczeń dla tych filtrów.")).toBeVisible();
});

test("trainer adds own notes and video to a base exercise", async ({ page }) => {
  await signUpAs(page, "Trenerem", "override-trainer");
  await page.goto("/trainer/exercises");
  await page.getByRole("searchbox", { name: "Szukaj ćwiczenia" }).fill("przysiad ze sztangą");
  await page.getByRole("link", { name: /Przysiad ze sztangą/ }).click();

  await expect(page.getByRole("heading", { name: "Przysiad ze sztangą" })).toBeVisible();
  await expect(page.getByText("Ćwiczenie z biblioteki bazowej")).toBeVisible();
  await expect(page.getByRole("button", { name: "Archiwizuj ćwiczenie" })).toHaveCount(0);

  const cues = page.getByRole("textbox", { name: "Wskazówki dla podopiecznego" });
  const video = page.getByRole("textbox", { name: "Link do wideo" });

  await video.fill("youtube.com/x");
  await page.getByRole("button", { name: "Zapisz", exact: true }).click();
  await expect(page.getByText("Link musi zaczynać się od http:// albo https://.")).toBeVisible();

  await cues.fill("Pas od 80 kg.");
  await video.fill("https://youtu.be/przysiad");
  await page.getByRole("button", { name: "Zapisz", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano." })).toBeVisible();

  await page.reload();
  await expect(cues).toHaveValue("Pas od 80 kg.");
  await expect(video).toHaveValue("https://youtu.be/przysiad");

  // "Create own version" opens the new-exercise form pre-filled from this exercise.
  await page.getByRole("link", { name: "Utwórz własną wersję" }).click();
  await expect(page.getByRole("textbox", { name: "Nazwa ćwiczenia" })).toHaveValue(
    "Przysiad ze sztangą (własne)",
  );
  await expect(page.getByRole("textbox", { name: "Wskazówki dla podopiecznego" })).toHaveValue(
    "Pas od 80 kg.",
  );
});
