@AGENTS.md

# Project rules

These are the rules for writing code and working with this repo. They apply to every agent and contributor.

## Language

- Write everything in English: code comments, identifiers, commit messages, PR descriptions, docs, and context files (CLAUDE.md, AGENTS.md, plans, notes).
- Write in English even when the conversation with the user is in Polish.
- Exception: `docs/plan-mvp.md` stays in Polish as it is. Don't translate it.
- Some existing code and config comments are in Polish. When you edit a line or block that has one, translate that comment to English. Don't translate whole files that are otherwise unrelated to your change.
- User-facing UI copy follows the product's chosen locale, not this rule.

## Workflow: one sub-step at a time

Steps from `docs/plan-mvp.md` are too big for one context window. Split them, then work through them one by one, with the user's approval between them.

### Splitting a step

- Before writing code for a step, propose its sub-steps (N.1, N.2, …) and write them into the step's section of `docs/plan-mvp.md` (in Polish). Wait for the user to accept the split.
- Each sub-step is a meaningful piece of functionality that the user can check on its own: a screen, a flow, an RPC with its tests. Not a layer (not "all migrations", then "all UI").
- Keep each one small: as a rough limit, at most one migration, one new screen or flow, and about 5–8 changed source files plus their tests. If a sub-step is bigger, split it again.
- List what each sub-step covers in one or two lines: routes, RPCs, files or modules, tests.

### Doing a sub-step

- Do exactly one sub-step per turn. Do not start the next one, even if it looks small or the split is already accepted.
- Read only what the sub-step needs. Don't read whole large files when a section is enough. Pipe long command output through `tail` or `grep`.
- Run the checks that fit the change: `pnpm check` always; `pnpm db:reset && pnpm db:types && pnpm db:test && pnpm db:lint` after a migration; the related Playwright spec when a flow changes; the UI check from the global instructions when the UI changes.
- Then stop and report: what changed (files, routes, migrations), check results with real numbers, anything left open, and the manual check steps for the user (in Polish).
- End the report with one question that asks for the commit and previews the next sub-step: its number, what it will build, and the main files or migration it will touch. Example: "Commit as `Step 7.3: …`? Next up is 7.4: … (files …)."
- Wait for the user's approval or corrections before going on. If they approve without changes, make the commit and start the previewed sub-step in the same turn.

### Commits, pushes and PRs

- Never commit without the user's explicit go-ahead. Finishing a sub-step is not an approval to commit.
- When the user approves, make one commit per sub-step, titled `Step N.M: <short summary>`.
- Do not push, open a PR or merge unless the user asks for it.
- Update the step's status line ("Stan") in `docs/plan-mvp.md` as part of the sub-step that finishes the step.

## Code conventions

Follow the patterns already in the repo. Before writing a new component, helper or query, look for an existing one in `src/components/` and `src/lib/` and use it.

### Stack facts

- Next.js 16 App Router with Cache Components (read `node_modules/next/dist/docs/` first, see AGENTS.md), React 19, TypeScript strict, Tailwind CSS 4, shadcn/ui in the `base-nova` style on Base UI, Supabase via `@supabase/ssr`, Zod 4, Vitest, Playwright, pnpm.
- Import from `@/…` across folders; use relative imports only inside the same route folder.
- Use `cn` from `@/lib/utils`. Icons come from `lucide-react`, with `aria-hidden` on decorative ones.
- Prettier sorts Tailwind classes (`pnpm format`). Don't fight it.

### Shared UI: use these, don't rebuild them

- `src/components/page-shell.tsx`: `PageShell` (the page column of every screen), `AppHeader` (brand, title, subtitle, sign out), `Card`, `PageSkeleton` (Suspense fallback), `BrandMark`.
- `src/components/back-link.tsx`: `BackLink` above the header of sub-pages.
- `src/components/form-fields.tsx`: `fieldClass`, `textareaClass`, `saveButtonClass` for form inputs and the main save button; `Section` (titled form block), `FieldError` (per-field error, linked with `aria-describedby`), `FormMessage` (form-level error with `role="alert"`).
- `src/components/modal.tsx`: `Modal` (native `<dialog>`; `variant="sheet"` for bottom sheets, `"full"` for full-screen pickers). Don't write another `<dialog>`.
- `src/components/ui/`: shadcn components (`Button`, `Input`, `Label`). Add new ones with `pnpm dlx shadcn@latest add <name>` instead of writing them by hand.
- A component that lives in a route folder (for example `NumberStepper`, `StatusBadge` in `src/app/trainer/plans/`) moves to `src/components/` as soon as a second route needs it. Don't copy it.
- Don't repeat long class strings for the same look in several places. If you need the same button or link style twice, reuse an existing class constant or add one next to the others.

### Theme

- Dark theme only. Use the tokens from `src/app/globals.css` (`bg-primary`, `bg-card`, `bg-field`, `text-muted-foreground`, `border-input`, `rounded-card`, `rounded-field`, …), never raw hex colors or arbitrary radii. Details in `docs/ui-references.md`.
- Numbers the athlete reads (timer, kg, reps, RIR) use `font-numeric`.
- Mobile first: design for 375 px, big touch targets (inputs and main buttons `h-12`/`h-13`), focus rings with `focus-visible:ring-3 focus-visible:ring-ring/50`.

### Routes and pages

- One folder per route in `src/app/`; components used by only that route sit next to `page.tsx` in kebab-case files (`exercise-form.tsx`, `actions.ts`).
- Page pattern: the default export renders `PageShell` (and `BackLink`) and wraps an async inner component in `<Suspense fallback={<PageSkeleton />}>`. The inner component calls `requireRole(role, currentPath)` (or `requireUser`) from `@/lib/auth/session`, then loads data. Use `notFound()` for missing records.
- Type props with the generated `PageProps<"/route/[param]">` and `await params`.
- Set `export const metadata = { title: "<Name> · Own The Set" }`.
- Mark files `"use client"` only when they need state, effects or event handlers. Keep pages as Server Components.

### Data and server code

- Server code uses `createClient()` from `@/lib/supabase/server`; browser code uses `@/lib/supabase/client`. Modules that must stay on the server start with `import "server-only"`.
- Reads live in `src/lib/<domain>/queries.ts`: functions that take the Supabase client, select explicit columns and map snake_case rows to camelCase types.
- Writes go through Server Actions in the route's `actions.ts` (`"use server"`): check the role first, parse input with the domain's Zod parser, call Supabase, return a typed state (`{ errors, message, saved }`) and call `refresh()` from `next/cache` after a successful write. Forms use `useActionState` with these actions.
- Multi-row or multi-table writes go into one Postgres function (RPC), not several calls from TypeScript.
- Validation lives in `src/lib/<domain>/form.ts`: Zod schemas, a `parse…Form(formData)` that returns `{ ok: true, data } | { ok: false, errors }`, with Polish error messages. Unit-test it.
- Pure domain logic (progression engine, workout session, formatting) stays in `src/lib/` without Supabase or React, so it runs offline and is easy to test.
- Ids for records created on the phone come from `newId()` in `@/lib/ids`; writes must be idempotent by id.

### Database

- New migration: `pnpm exec supabase migration new <name>`. Never edit a migration that is already on `main`.
- Start the migration with a comment: which step it belongs to and what it does.
- Every table has RLS. Policy helpers go in the `private` schema. Functions use `set search_path = ''` and fully qualified names; prefer `security invoker` so RLS applies, and explain any `security definer`.
- Errors meant for the user are raised in Polish with an errcode (`42501` no permission, `22023` bad input, `P0002` not found); actions show `error.message` only for these codes and a generic message otherwise.
- Every migration gets pgTAP tests in `supabase/tests/database/`. Regenerate and commit `src/lib/supabase/database.types.ts` with `pnpm db:types`.

### Tests

- Unit tests sit next to the code as `*.test.ts` (Vitest).
- E2E tests are in `e2e/`, one spec per feature, reusing the helpers in `e2e/helpers/` (sign in via Mailpit codes, unique emails, plan setup). They run on phone and desktop.
- Select elements by role and accessible name, not by CSS classes.

## Pull requests

- PR descriptions follow `.github/pull_request_template.md`: title "Step N: …", one short entry per sub-step, then Database, Notes, Checks and Reviewer setup. Keep entries to one or two lines; drop empty sections.
