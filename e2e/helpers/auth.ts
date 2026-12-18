import { expect, type Browser, type Page } from "@playwright/test";

// Local Supabase sends auth emails to Mailpit; its API lets tests read the sign-in code.
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitSearch = { messages: { ID: string; Created: string }[] };
type MailpitMessage = { Text: string; HTML: string };

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.test`;
}

/** Polls Mailpit for the newest email to `email` and returns the 6-digit code in it. */
export async function readSignInCode(email: string, after: Date): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=5`,
    );
    if (search.ok) {
      const { messages } = (await search.json()) as MailpitSearch;
      const latest = messages.find((m) => new Date(m.Created) >= new Date(after.getTime() - 1000));
      if (latest) {
        const res = await fetch(`${MAILPIT_URL}/api/v1/message/${latest.ID}`);
        const message = (await res.json()) as MailpitMessage;
        const code = (message.Text || message.HTML).match(/\b(\d{6})\b/)?.[1];
        if (code) return code;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`No sign-in code for ${email} in Mailpit`);
}

/** Signs in on the /login screen with an emailed code. The page must already be on /login. */
export async function signInWithEmailCode(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Zaloguj się" })).toBeVisible();
  const sentAt = new Date();
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Wyślij kod" }).click();
  await expect(page.getByLabel("Kod z e-maila")).toBeVisible();

  const code = await readSignInCode(email, sentAt);
  await page.getByLabel("Kod z e-maila").fill(code);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
}

/** Creates a fresh account with an emailed code and picks its role on /onboarding. */
export async function signUpAs(page: Page, role: "Trenerem" | "Podopiecznym", prefix: string) {
  await page.goto("/login");
  await signInWithEmailCode(page, uniqueEmail(prefix));
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole("button", { name: new RegExp(role) }).click();
  await expect(page).toHaveURL(role === "Trenerem" ? /\/trainer$/ : /\/app$/);
}

/**
 * Signs up a trainer and an athlete in two browser contexts and links them through an invite.
 * Returns both pages; the trainer ends on /trainer, the athlete on /app.
 */
export async function trainerWithAthlete(browser: Browser, prefix: string) {
  const trainerContext = await browser.newContext();
  const trainer = await trainerContext.newPage();
  await signUpAs(trainer, "Trenerem", `${prefix}-trainer`);
  await trainer.getByRole("button", { name: "Utwórz link zaproszenia" }).click();
  const inviteUrl = await trainer.getByRole("textbox", { name: "Link zaproszenia" }).inputValue();

  const athleteEmail = uniqueEmail(`${prefix}-athlete`);
  const athleteContext = await browser.newContext();
  const athlete = await athleteContext.newPage();
  await athlete.goto(new URL(inviteUrl).pathname);
  await athlete.getByRole("link", { name: "Zaloguj się i dołącz" }).click();
  await signInWithEmailCode(athlete, athleteEmail);
  await athlete.getByRole("button", { name: /^Dołącz do:/ }).click();
  await expect(athlete).toHaveURL(/\/app$/);

  return { trainer, athlete, athleteName: athleteEmail.split("@")[0] };
}
