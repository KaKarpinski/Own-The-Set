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

Strona startowa pokazuje status połączenia z Supabase („Supabase: połączono”).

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

Po każdej zmianie migracji: `pnpm db:reset && pnpm db:types`, a wygenerowane typy commitujemy.

## Struktura

```
src/app/                 trasy App Router
src/components/ui/       komponenty shadcn/ui (`pnpm dlx shadcn@latest add <nazwa>`)
src/lib/env.ts           walidacja zmiennych środowiskowych (Zod)
src/lib/supabase/        klienci Supabase (client.ts, server.ts) + wygenerowane typy
supabase/                config.jsonc, migracje, seed
e2e/                     testy Playwright
```

## Theme

Tylko ciemny motyw, kolor wiodący mięta `#4FE0B5` (`bg-primary`). Tokeny w `src/app/globals.css`, opis w `docs/ui-references.md`. Liczby (timer, kg, powtórzenia, RIR) klasą `font-numeric` (Space Grotesk).

## CI

GitHub Actions (`.github/workflows/ci.yml`): lint, format, typecheck, Vitest oraz build + Playwright (Chromium). CI nie uruchamia Supabase; testy na bazie (RLS) dojdą w kroku 2.
