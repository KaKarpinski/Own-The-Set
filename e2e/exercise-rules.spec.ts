import { expect, test } from "@playwright/test";
import { trainerWithAthlete } from "./helpers/auth";
import { buildActivePlan } from "./helpers/plans";

test("the exercise's rule and amount drive the athlete's suggestion", async ({ browser }) => {
  test.setTimeout(120_000);
  const { trainer, athlete: page, athleteName } = await trainerWithAthlete(browser, "ex-rules");

  // An own rule: reps below the range → −5 kg, at the top → +1 step.
  await trainer.goto("/trainer/rules/new");
  await trainer.getByRole("textbox", { name: "Nazwa reguły" }).fill("Siłowa");
  await trainer.getByRole("button", { name: "Dodaj warunek" }).click();
  await trainer.getByRole("button", { name: "Zapisz regułę" }).click();
  await expect(trainer).toHaveURL(/\/trainer\/rules$/);

  await buildActivePlan(trainer);
  const overview = trainer.getByRole("heading", { name: "Progresja ćwiczeń" }).locator("..");
  await expect(overview).toContainText(
    "Wszystkie ćwiczenia z ciężarem: reguła domyślna (e1RM-autoreg).",
  );

  // The trap bar deadlift adds 10 kg instead of the rule's 1 step.
  await trainer.getByRole("link", { name: "Edytuj dzień A" }).click();
  await trainer.getByRole("button", { name: "Edytuj receptę: Martwy ciąg trap bar" }).click();
  const progression = trainer
    .getByRole("dialog", { name: "Recepta: Martwy ciąg trap bar" })
    .getByRole("group", { name: "Progresja" });
  await progression.getByRole("combobox", { name: "Reguła" }).selectOption({ label: "Siłowa" });
  await progression.getByRole("textbox", { name: "Dokładaj o" }).fill("10");
  await progression.getByRole("combobox", { name: "Dokładaj o: jednostka" }).selectOption("kg");
  await trainer.getByRole("button", { name: "Gotowe" }).click();
  await trainer.getByRole("button", { name: "Zapisz dzień" }).click();
  await expect(trainer.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();

  await trainer.getByRole("link", { name: "Blok treningowy" }).click();
  await expect(overview.getByRole("listitem")).toHaveText(["Martwy ciąg trap barSiłowa · +10 kg"]);
  await expect(overview).toContainText("Pozostałe ćwiczenia z ciężarem: reguła domyślna");

  // The athlete hits the top of the range: the next set is 80 kg, not 72,5 kg.
  await page.goto("/app");
  await page.getByRole("button", { name: "Rozpocznij: tydzień 1, dzień A" }).click();
  const trapBar = page.getByRole("article", { name: "Martwy ciąg trap bar" });
  const where = (set: string) => `seria ${set}, Martwy ciąg trap bar`;
  await trapBar.getByRole("textbox", { name: `Powtórzenia, ${where("1")}` }).fill("12");
  await trapBar.getByRole("button", { name: `Zalicz: ${where("1")}` }).click();
  await expect(trapBar).toContainText("zwiększ do 80 kg");
  await expect(
    trapBar.getByRole("textbox", { name: `Ciężar w kg, ${where("2")}` }),
  ).toHaveAttribute("placeholder", "80");
  await trapBar.getByRole("button", { name: `Zalicz: ${where("2")}` }).click();
  await expect(page.getByLabel("Zapisano")).toBeVisible();

  // The trainer sees which rule suggested the sets.
  await trainer.goto("/trainer");
  await trainer.getByTestId("athlete-list").getByRole("link", { name: athleteName }).click();
  await trainer.getByRole("list", { name: "Treningi podopiecznego" }).getByRole("link").click();
  await expect(trainer.getByRole("article", { name: "Martwy ciąg trap bar" })).toContainText(
    "Reguła: Siłowa",
  );

  // Deleting the rule warns that an exercise uses it.
  await trainer.goto("/trainer/rules");
  await trainer.getByRole("link", { name: "Siłowa" }).click();
  await trainer.getByRole("button", { name: "Usuń regułę" }).click();
  await expect(
    trainer.getByText("Reguła jest ustawiona przy 1 ćwiczeniu w planach."),
  ).toBeVisible();
});
