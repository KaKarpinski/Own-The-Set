import { expect, test } from "@playwright/test";

test("strona startowa renderuje się z theme aplikacji", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Szkielet aplikacji" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zalicz serię" })).toBeVisible();
  // Status po sprawdzeniu: "ok" z lokalnym Supabase, "down" w CI bez bazy.
  await expect(
    page.locator('[data-testid="supabase-status"]:not([data-state="checking"])'),
  ).toBeVisible();
});
