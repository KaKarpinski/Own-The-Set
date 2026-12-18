import { expect, test } from "@playwright/test";
import { signInWithEmailCode, uniqueEmail } from "./helpers/auth";

test("signed-out visitors are sent to /login, keeping the target path", async ({ page }) => {
  await page.goto("/trainer");
  await expect(page).toHaveURL(/\/login\?next=%2Ftrainer$/);
  await expect(page.getByRole("button", { name: "Kontynuuj z Google" })).toBeVisible();

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("a wrong code shows an error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(uniqueEmail("wrong-code"));
  await page.getByRole("button", { name: "Wyślij kod" }).click();
  await page.getByLabel("Kod z e-maila").fill("000000");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.locator("#login-error")).toHaveText("Nieprawidłowy albo wygasły kod.");
});

test("trainer invites an athlete, the athlete accepts, both see their views", async ({
  browser,
}) => {
  const trainerEmail = uniqueEmail("trainer");
  const athleteEmail = uniqueEmail("athlete");
  const trainerName = trainerEmail.split("@")[0];
  const athleteName = athleteEmail.split("@")[0];

  // Trainer: first sign-in, picks the trainer role, creates an invite link.
  const trainerContext = await browser.newContext();
  const trainer = await trainerContext.newPage();
  await trainer.goto("/login");
  await signInWithEmailCode(trainer, trainerEmail);
  await expect(trainer).toHaveURL(/\/onboarding$/);
  await trainer.getByRole("button", { name: /Trenerem/ }).click();
  await expect(trainer).toHaveURL(/\/trainer$/);
  await expect(trainer.getByText("Nie masz jeszcze podopiecznych.")).toBeVisible();

  await trainer.getByRole("button", { name: "Utwórz link zaproszenia" }).click();
  const linkInput = trainer.getByLabel("Link zaproszenia");
  await expect(linkInput).toBeVisible();
  const inviteUrl = await linkInput.inputValue();
  expect(inviteUrl).toMatch(/\/invite\/[0-9a-f]{32}$/);

  // Athlete: opens the link signed out, signs in, returns to the invite and accepts it.
  const athleteContext = await browser.newContext();
  const athlete = await athleteContext.newPage();
  await athlete.goto(new URL(inviteUrl).pathname);
  await expect(athlete.getByText(`${trainerName} zaprasza Cię do Own The Set`)).toBeVisible();
  await athlete.getByRole("link", { name: "Zaloguj się i dołącz" }).click();
  await signInWithEmailCode(athlete, athleteEmail);
  await expect(athlete).toHaveURL(/\/invite\/[0-9a-f]{32}$/);
  await athlete.getByRole("button", { name: `Dołącz do: ${trainerName}` }).click();

  await expect(athlete).toHaveURL(/\/app$/);
  await expect(athlete.getByTestId("trainer-list")).toHaveText(trainerName);

  // The athlete never saw the role picker and cannot open the trainer area.
  await athlete.goto("/trainer");
  await expect(athlete).toHaveURL(/\/app$/);

  // Trainer: the athlete is on the list and the used link is gone.
  await trainer.reload();
  await expect(trainer.getByTestId("athlete-list")).toContainText(athleteName);
  await expect(trainer.getByLabel("Link zaproszenia")).toHaveCount(0);

  // The link cannot be used again.
  await athlete.goto(new URL(inviteUrl).pathname);
  await expect(athlete.getByRole("heading", { name: "Link już wykorzystany" })).toBeVisible();

  await trainerContext.close();
  await athleteContext.close();
});
