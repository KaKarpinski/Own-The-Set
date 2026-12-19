import { expect, test } from "@playwright/test";
import { signUpAs } from "./helpers/auth";

test("trainer builds a rule, checks it on the example and makes it the default", async ({
  page,
}) => {
  await signUpAs(page, "Trenerem", "rules-trainer");
  await page.getByRole("link", { name: /Reguły progresji/ }).click();
  await expect(page).toHaveURL(/\/trainer\/rules$/);

  // The system example rule is the default until the trainer picks their own.
  const system = page.getByRole("article", { name: "e1RM-autoreg" });
  await expect(system).toContainText("Przykładowa");
  await expect(system).toContainText("Domyślna");
  await expect(system.getByRole("button", { name: "Ustaw jako domyślną" })).toHaveCount(0);
  await expect(page.getByText("Nie masz jeszcze własnych reguł.")).toBeVisible();

  await page.getByRole("link", { name: "Nowa reguła" }).click();
  await expect(page.getByRole("heading", { name: "Nowa reguła" })).toBeVisible();

  // Without a name the server rejects the rule.
  await page.getByRole("button", { name: "Zapisz regułę" }).click();
  await expect(page.getByText("Podaj nazwę reguły.")).toBeVisible();
  await page.getByRole("textbox", { name: "Nazwa reguły" }).fill("Ostrożna progresja");

  // Condition 1 starts from the example: reps below the range → −5 kg.
  await expect(page.getByRole("combobox", { name: "Warunek 1: powtórzenia" })).toHaveValue(
    "below_range",
  );
  await expect(page.getByRole("combobox", { name: "Warunek 1: akcja" })).toHaveValue("decrease");
  await expect(page.getByRole("textbox", { name: "Warunek 1: wartość" })).toHaveValue("5");
  await expect(page.getByRole("combobox", { name: "Warunek 1: jednostka" })).toHaveValue("kg");

  // Condition 2: at the top of the range and RIR above the target → +1 step.
  await page.getByRole("button", { name: "Dodaj warunek" }).click();
  await page.getByRole("button", { name: "Warunek 2: dodaj RIR" }).click();
  await page
    .getByRole("combobox", { name: "Warunek 2: RIR" })
    .selectOption({ label: "powyżej celu" });
  await expect(page.getByRole("combobox", { name: "Warunek 2: powtórzenia" })).toHaveValue(
    "at_top",
  );
  await expect(page.getByRole("combobox", { name: "Warunek 2: akcja" })).toHaveValue("increase");
  // A rule has one increase and one decrease: condition 1 cannot become a second increase.
  await expect(
    page
      .getByRole("combobox", { name: "Warunek 1: akcja" })
      .getByRole("option", { name: "zwiększ" }),
  ).toBeDisabled();

  // The example: 8–12, RIR 2, 70 kg × 6 at RIR 2.
  const own = page.getByRole("group", { name: "Twoja reguła" });
  const example = page.getByRole("group", { name: "e1RM-autoreg (przykładowa)" });
  await expect(own).toContainText("65 kg");
  await expect(own).toContainText(
    "6 powt. przy RIR 2, powtórzenia poniżej zakresu 8–12: zmniejsz do 65 kg",
  );
  await expect(example).toContainText(
    "6 powt. przy RIR 2, poniżej zakresu 8–12: zmniejsz do 65 kg",
  );

  await page.getByRole("textbox", { name: "Powtórzenia", exact: true }).fill("12");
  await page.getByRole("textbox", { name: "RIR", exact: true }).fill("3");
  await expect(own).toContainText("72,5 kg");
  await expect(own).toContainText("RIR powyżej celu 2: zwiększ do 72,5 kg");

  // Reorder and remove: condition 2 moves up, then back down.
  await page.getByRole("button", { name: "Warunek 2: przesuń w górę" }).click();
  await expect(page.getByRole("combobox", { name: "Warunek 1: powtórzenia" })).toHaveValue(
    "at_top",
  );
  await page.getByRole("button", { name: "Warunek 1: przesuń w dół" }).click();
  await expect(page.getByRole("combobox", { name: "Warunek 1: powtórzenia" })).toHaveValue(
    "below_range",
  );

  // A rejected save keeps what the builder shows (React must not reset the form).
  const name = page.getByRole("textbox", { name: "Nazwa reguły" });
  await name.fill("");
  await page.getByRole("button", { name: "Zapisz regułę" }).click();
  await expect(page.getByText("Podaj nazwę reguły.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Warunek 2: powtórzenia" })).toHaveValue(
    "at_top",
  );
  await expect(page.getByRole("combobox", { name: "Warunek 2: jednostka" })).toHaveValue("step");
  await name.fill("Ostrożna progresja");

  await page.getByRole("button", { name: "Zapisz regułę" }).click();
  await expect(page).toHaveURL(/\/trainer\/rules$/);

  const rule = page.getByRole("article", { name: "Ostrożna progresja" });
  await expect(rule).toContainText("Kiedy: następna seria");
  await expect(rule).toContainText("Jeżeli powtórzenia poniżej zakresu → zmniejsz ciężar o 5 kg");
  await expect(rule).toContainText(
    "Jeżeli powtórzenia na górnej granicy i RIR powyżej celu → zwiększ ciężar o 1 skok sprzętu",
  );

  // Make it the default: the badge moves from the system rule to the trainer's rule.
  await rule.getByRole("button", { name: "Ustaw jako domyślną" }).click();
  await expect(rule).toContainText("Domyślna");
  await expect(system).not.toContainText("Domyślna");

  // And back to the system rule.
  await system.getByRole("button", { name: "Ustaw jako domyślną" }).click();
  await expect(system).toContainText("Domyślna");
  await expect(rule.getByRole("button", { name: "Ustaw jako domyślną" })).toBeVisible();
});

test("trainer edits and deletes an own rule", async ({ page }) => {
  await signUpAs(page, "Trenerem", "rules-edit");
  await page.goto("/trainer/rules/new");
  await page.getByRole("textbox", { name: "Nazwa reguły" }).fill("Do zmiany");
  await page.getByRole("button", { name: "Zapisz regułę" }).click();
  await expect(page).toHaveURL(/\/trainer\/rules$/);

  await page.getByRole("link", { name: "Do zmiany" }).click();
  await expect(page.getByRole("heading", { name: "Edytuj regułę" })).toBeVisible();
  await page.getByRole("radiogroup", { name: "Kiedy" }).getByText("następny trening").click();
  await expect(page.getByRole("radio", { name: "następny trening" })).toBeChecked();
  await page.getByRole("combobox", { name: "Warunek 1: jednostka" }).selectOption("percent");
  await page.getByRole("textbox", { name: "Warunek 1: wartość" }).fill("80");
  await page.getByRole("button", { name: "Zapisz regułę" }).click();
  await expect(page.getByText("Najwyżej 50%.")).toBeVisible();
  await page.getByRole("textbox", { name: "Warunek 1: wartość" }).fill("5");
  await page.getByRole("button", { name: "Zapisz regułę" }).click();

  const rule = page.getByRole("article", { name: "Do zmiany" });
  await expect(rule).toContainText("Kiedy: następny trening");
  await expect(rule).toContainText("zmniejsz ciężar o 5%");

  await rule.getByRole("button", { name: "Ustaw jako domyślną" }).click();
  await expect(rule).toContainText("Domyślna");

  await page.getByRole("link", { name: "Do zmiany" }).click();
  await page.getByRole("button", { name: "Usuń regułę" }).click();
  await page.getByRole("button", { name: "Tak, usuń" }).click();
  await expect(page).toHaveURL(/\/trainer\/rules$/);
  await expect(page.getByRole("article", { name: "Do zmiany" })).toHaveCount(0);
  // The deleted rule was the default, so the system rule applies again.
  await expect(page.getByRole("article", { name: "e1RM-autoreg" })).toContainText("Domyślna");
});
