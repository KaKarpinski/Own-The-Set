# Own The Set

Web app (PWA): trener układa plan treningowy, podopieczny loguje serie na siłowni i dostaje podpowiedź ciężaru na kolejną serię. Plan MVP: [`docs/plan-mvp.md`](docs/plan-mvp.md), theme i referencje UI: [`docs/ui-references.md`](docs/ui-references.md).

## Stack

Next.js 16 (App Router, TypeScript strict) · Tailwind CSS 4 · shadcn/ui (Base UI) · Supabase (`@supabase/ssr`, lokalnie przez Supabase CLI) · Zod · Vitest · Playwright · ESLint + Prettier · pnpm.

## Wymagania

- Node.js 24 (`nvm use`, wersja w `.nvmrc`)
- pnpm przez Corepack: `corepack enable pnpm`
- Docker (działający) dla lokalnego Supabase

## Uruchomienie

```bash
pnpm install
pnpm db:start   # lokalny Supabase w Dockerze (pierwszy start pobiera obrazy)
pnpm db:env     # zapisuje URL i publishable key do .env.local
pnpm dev        # http://localhost:3000
```

Open http://localhost:3000 (use `localhost`, not `127.0.0.1`: Supabase Auth redirects to `localhost`). Signed-out visitors land on `/login`; sign-in codes from local email arrive in Mailpit (below).

Ręcznie zamiast `pnpm db:env`: `cp .env.example .env.local` i wpisz wartości z `pnpm db:status`.

Lokalne usługi: API `http://127.0.0.1:54321`, Studio `http://127.0.0.1:54323`, Mailpit (maile z Auth) `http://127.0.0.1:54324`, Postgres `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.

## Skrypty

| Skrypt                             | Co robi                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `pnpm dev` / `build` / `start`     | Next.js                                                                    |
| `pnpm lint`                        | ESLint                                                                     |
| `pnpm format` / `format:check`     | Prettier (z sortowaniem klas Tailwind)                                     |
| `pnpm typecheck`                   | `next typegen` + `tsc --noEmit`                                            |
| `pnpm test` / `test:watch`         | Vitest (testy `src/**/*.test.ts(x)`)                                       |
| `pnpm test:e2e`                    | Playwright (`e2e/`, telefon + desktop); korzysta z działającego `pnpm dev` |
| `pnpm check`                       | lint + format + typecheck + test (to samo co CI)                           |
| `pnpm db:start` / `stop` / `reset` | lokalny Supabase; `reset` odtwarza bazę z `supabase/migrations` i seeda    |
| `pnpm db:env`                      | zapisuje dane lokalnego Supabase do `.env.local`                           |
| `pnpm db:types`                    | generuje typy TS z lokalnej bazy do `src/lib/supabase/database.types.ts`   |
| `pnpm db:test`                     | testy RLS w pgTAP (`supabase/tests/database/`)                             |
| `pnpm db:lint`                     | linter funkcji SQL (schematy `public` i `private`)                         |

Po każdej zmianie migracji: `pnpm db:reset && pnpm db:types && pnpm db:test`, a wygenerowane typy commitujemy (CI sprawdza, czy są aktualne). Nowa migracja: `pnpm exec supabase migration new <nazwa>`.

## Authentication

Supabase Auth, passwordless:

- **Google** (OAuth). Locally it needs a Google OAuth client; see "Google sign-in (local)" below. Without it the button returns to `/login` with an error.
- **Email code**: a 6-digit code (`supabase/templates/otp-code.html`). Locally the email lands in Mailpit at http://127.0.0.1:54324.

The first sign-in creates the account without a role. `/onboarding` lets the user pick trainer or athlete once (`choose_role` RPC). Opening a trainer's invite link (`/invite/<token>`) skips that screen: accepting it makes the account an athlete linked to the trainer (`accept_invite` RPC).

| Path                        | Who                                |
| --------------------------- | ---------------------------------- |
| `/login`, `/invite/<token>` | everyone                           |
| `/onboarding`               | signed in, no role yet             |
| `/trainer`                  | trainer: athletes and invite links |
| `/app`                      | athlete                            |
| `/admin`                    | admin (placeholder)                |

`src/proxy.ts` refreshes the session on every request and sends signed-out visitors from protected paths to `/login?next=…`. Role checks live in `src/lib/auth/session.ts` (`requireUser`, `requireRole`).

### Google sign-in (local)

1. Google Cloud Console → new project → Google Auth Platform: External audience, status Testing, add test users.
2. Clients → Create client → Web application. Authorized redirect URIs: `http://127.0.0.1:54321/auth/v1/callback` and `http://localhost:54321/auth/v1/callback`.
3. Put the keys in `supabase/.env` (gitignored):
   ```
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=…apps.googleusercontent.com
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=…
   ```
4. `pnpm db:stop && pnpm db:start`.

In production the same keys go to the Supabase dashboard (Authentication → Providers → Google), with `https://<project-ref>.supabase.co/auth/v1/callback` as the redirect URI.

## Baza danych

Schemat MVP: `supabase/migrations/` (tabele z sekcji 3 planu). Każda tabela ma RLS; funkcje pomocnicze polityk są w schemacie `private`, którego API nie wystawia. Rola `anon` nie ma dostępu do żadnej tabeli.

- Profil (`profiles`) powstaje triggerem przy rejestracji, bez roli (`role = NULL`). Przy pierwszym logowaniu użytkownik wybiera rolę raz, przez RPC `choose_role('trainer' | 'athlete')`. Konto bez roli nie może niczego zapisać. Zmiana roli później i nadanie admina tylko ręcznie: `update public.profiles set role = 'admin' where id = '…';` (np. w Studio).
- Uprawnienia trenera do podopiecznego daje tylko relacja `trainer_athletes` ze statusem `active`.
- Seed (`supabase/seed.sql`): equipment with weight steps, the base exercise library (every exercise from the trainer's Excel plan, with the file's spellings as aliases) and the system progression rule.

## Trainer's plan (one-time load)

The trainer's current Excel plan is loaded into the database once, as a SQL script, not through the app. The app has no Excel import.

- The script lives in `fixtures/private/plan-seed.sql` next to the original file. That folder is git-ignored: it is real training data and the repo is public.
- Run it once per database (local, then production) after both people have signed in and chosen their roles, and after `supabase/seed.sql` is loaded. Set the two e-mails at the top and run it in the Supabase Studio SQL editor (or `psql` as `postgres`). In one transaction it links the athlete to the trainer, saves the video links as the trainer's exercise overrides and creates the plan. It refuses to run twice for the same plan name.

## Offline and PWA

The athlete can run a whole workout without the network. The pieces:

- **Outbox** (`src/lib/offline/sync-queue.ts`, `src/lib/workout/sync.ts`): every change of a workout goes into an IndexedDB queue (Dexie, database `own-the-set`) together with the local copy of the workout, in one transaction. The queue sends the changes in order, retries with backoff (1 s up to 30 s) and resumes on `online`. Writes are idempotent by UUID. A write the database refuses for good (bad data, no permission) is moved to the `rejected` table so it does not block the rest.
- **Last-write-wins**: a trigger on `workouts`, `workout_exercises` and `set_logs` skips an update older than the stored `client_updated_at`, so a late queue cannot overwrite newer data.
- **Workout on the phone** (`src/lib/workout/local.ts`): the workout in progress is kept in IndexedDB on every change, so a reload or a closed tab loses nothing. The copy goes away once the finish reaches the server.
- **Day pack** (`src/lib/workout/day-pack.ts`): the athlete home stores the next plan day on the phone, so "Rozpocznij" can build the workout and queue its start without the network (`start_workout` takes the phone's ids and start time).
- **Service worker** (`src/app/sw.ts`, Serwist, served at `/serwist/sw.js`): precaches the build's static files and `/offline`, keeps the last copy of every `/app…` page (network first, copy after 4 s), and without a copy serves `/offline`, which opens the workout from the phone's copy or says there is no connection. `src/app/manifest.ts` makes the app installable.

Things to know:

- The service worker is registered only in production builds. In `pnpm dev` it is off, so check offline behaviour with `pnpm build && pnpm start`. `e2e/pwa.spec.ts` runs only with `CI=1` (production build).
- A page is kept only after it was loaded through the service worker: after the first visit, reload once. A new build drops the kept pages (they link to old chunks), so the home works offline again after one visit online.
- The sign-in page clears the kept pages. Unsent changes in the outbox stay.
- In Chrome DevTools: Application → Service workers / Cache storage / IndexedDB; Network → Offline to cut the network.

## Rest timer

The rest timer sits at the top of the workout screen. The athlete starts every rest with a tap; logging a set never starts one.

- **Logic** (`src/lib/workout/rest-timer.ts`): the time left comes from the stored end time (`endsAt`), not from a ticking counter, so it is right after a locked screen or a switch to another app. The suggested rest is `rest_s` of the exercise of the last logged set; in a superset, of the last exercise of the group. Before the first set it is the current exercise, and 90 s when the plan has no rest.
- **Screen** (`src/app/app/workouts/[workoutId]/`): `rest-timer.tsx` is the panel (tap to start, countdown with ±15 s and "Zakończ wcześniej", "KONIEC PRZERWY"). `use-rest-timer.ts` keeps the timer with the workout copy on the phone, so a reload keeps it. At the end, `rest-alert.ts` vibrates and beeps once per rest. `use-wake-lock.ts` keeps the screen on.

Limits of a web app:

- Nothing sounds while the screen is locked. The signal comes when the athlete is back. A real background notification is planned after the MVP.
- iOS has no vibration. Safari may also hold back the sound after the app was in the background until the next tap.
- Wake Lock needs iOS 16.4 or newer.

## Trainer: athlete workouts

The trainer reads, never edits, how athletes do their plans. A name in "Podopieczni" on `/trainer` opens the athlete.

- **`/trainer/athletes/[athleteId]`**: the active plan and the athlete's workouts, newest first: week and day, start (Polish time), duration, status, working sets and a "Notatka" mark when anything has a note.
- **`/trainer/athletes/[athleteId]/workouts/[workoutId]`**: each exercise with the guideline from the time of the workout, substitutes ("Zamiennik, zamiast: …") and skips, the athlete's notes highlighted, and the sets: warm-up or working, values, RIR, and whether the athlete took the suggestion or changed it.
- **Code:** reads in `src/lib/workout/trainer-queries.ts`, formatting in the pure `src/lib/workout/review.ts` (Vitest). No migration: RLS from step 2 already lets a trainer read workouts of active athletes only (`private.can_read_athlete_data`, tested in `rls.test.sql`). Anyone else gets 404.
- The trainer sees what the athlete's phone has sent; a workout done offline shows up after it syncs.

## Progression rules

A rule suggests the athlete's next weight. The system example rule is `e1rm-autoreg`; trainers build their own conditional rules in `/trainer/rules` ("if reps/RIR … then increase / decrease / keep", at most one increase and one decrease). Thresholds are relative to the prescription, so one rule fits a 6–8 and a 12–15 range.

- **Default rule:** the trainer's default (or the system one) applies to every weighted exercise without its own setting.
- **Per exercise in a plan:** the "Progresja" section of the prescription sheet picks a rule for the exercise and may override "Dokładaj o" / "Odejmuj o" (kg, % or equipment steps). It covers the exercise in every week and day of the plan and is saved with the day (`save_plan_day`, table `plan_exercise_progressions`). The plan view lists these settings in "Progresja ćwiczeń".
- **In the workout:** each exercise carries its resolved rule (`ruleForExercise` in `src/lib/progression/index.ts`), also in the offline day pack; a substitute keeps the planned exercise's rule. `set_logs.rule_id` records which rule suggested a set, and the trainer's workout view shows it ("Reguła: …").
- Deleting a rule sends its exercises back to the default rule; the delete confirmation says how many exercises use it. Bodyweight and timed exercises get no weight suggestions.

## Struktura

```
src/app/                 trasy App Router
src/components/ui/       komponenty shadcn/ui (`pnpm dlx shadcn@latest add <nazwa>`)
src/lib/env.ts           walidacja zmiennych środowiskowych (Zod)
src/lib/supabase/        klienci Supabase (client.ts, server.ts) + wygenerowane typy
supabase/                config.jsonc, migracje, seed
fixtures/private/        private data, git-ignored (the plan load script)
e2e/                     testy Playwright
```

## Theme

Tylko ciemny motyw, kolor wiodący mięta `#4FE0B5` (`bg-primary`). Tokeny w `src/app/globals.css`, opis w `docs/ui-references.md`. Liczby (timer, kg, powtórzenia, RIR) klasą `font-numeric` (Space Grotesk).

## CI

GitHub Actions (`.github/workflows/ci.yml`), trzy joby:

- `Lint, format, typecheck, test`
- `Database (migracje, RLS, typy)`: sam Postgres z Supabase CLI, `db:lint`, `db:test` i kontrola aktualności typów
- `Build + E2E (Playwright)`: Chromium against local Supabase (Auth + Mailpit), including the trainer invite flow

Wszystkie trzy powinny być wymagane w rulesecie gałęzi `main`.

## Deployment

Production: https://own-the-set.vercel.app (Vercel, built from `main`).

- **App:** Vercel project `own-the-set`. `vercel.json` runs functions in `fra1` (next to the database) and builds production only: branches get no preview deployments, so nothing but `main` talks to the production database. Node 24 (`engines` in `package.json`). Environment variables, Production only: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Both are public by design (they reach the browser; RLS protects the data). No secret or service-role key is used by the app.
- **Database:** Supabase project `zwbrgxvyjvretxgxqnax`, region `eu-central-1` (Frankfurt). Migrations and `supabase/seed.sql` were applied with the CLI. New hosted projects do not grant table access to the API roles by default; `20261219031154_grant_api_privileges.sql` grants it explicitly, like the local database.
- **New migration on production:** after it is merged to `main`, run `pnpm exec supabase db push --remote --dry-run` to see what goes out, then without `--dry-run`. The CLI needs `pnpm exec supabase login` once (in a normal terminal) and `pnpm exec supabase link --project-ref zwbrgxvyjvretxgxqnax`.
- Branch aliases such as `own-the-set-git-main-….vercel.app` sit behind Vercel login. Share only the production URL.
- **Sign-in (Supabase dashboard, Authentication):** the local `supabase/config.jsonc` does not carry over, so these are set by hand.
  - URL Configuration: Site URL `https://own-the-set.vercel.app`, redirect URL `https://own-the-set.vercel.app/**`.
  - Emails → SMTP Settings: custom SMTP through a Gmail account with an app password (host `smtp.gmail.com`, port 465, sender name "Own The Set"). The default Supabase mailer only sends to project members, and templates can't be edited without custom SMTP. Fine for a handful of users; move to a transactional provider with an own domain (e.g. Resend) if the app grows.
  - Emails → Templates: "Magic Link" and "Confirm signup" both use the subject "Twój kod logowania do Own The Set" and the body of `supabase/templates/otp-code.html` (6-digit code instead of a link). Keep them in sync when that file changes.
  - Sign In / Providers → Email: OTP length 6, expiry 3600 s, "Confirm email" on.
  - Sign In / Providers → Google: a separate production OAuth client (web application) in the same Google Cloud project as the local one, redirect URI `https://zwbrgxvyjvretxgxqnax.supabase.co/auth/v1/callback`. The consent screen is in Testing, so only the listed test users can sign in with Google and they see an "unverified app" warning; everyone else signs in with an email code. Publishing needs a privacy policy page (plan sub-step 10.6).
