<!--
Title: "Step N: short summary" (e.g. "Step 5: trainer exercises and plan editor").
Fill in the sections below and delete any that have nothing to say.
Keep entries to one or two lines; don't explain code the diff already shows.
These comments don't show up in the rendered PR.
-->

## Summary

<!-- One sentence on what the PR does. For a step: "Split into sub-steps N.1–N.x in docs/plan-mvp.md (Polish), one commit each." -->

<!-- One bullet per sub-step: **N.1 Sub-step name:** what it does, routes, key pieces. -->

- **N.1 …:**
- **N.2 …:**

## Database

<!-- New migrations, one line each, and what they do. RLS / security notes. Then the pgTAP total. -->

- `migration_file.sql`:
- pgTAP tests: … assertions in total. `db:lint` is clean.

## Notes

<!-- Decisions, framework quirks, deviations from the plan, open questions for the trainer. -->

-

## Checks

<!-- Keep the checks you ran, with real numbers. -->

- [ ] `pnpm check`: lint, typecheck and … unit tests.
- [ ] `pnpm db:test`: … assertions.
- [ ] `pnpm build`.
- [ ] Playwright: …/… on desktop and mobile.
- [ ] Screens checked at 375 and 1440 px.

## Reviewer setup

<!-- Commands to run before reviewing, e.g. `pnpm exec supabase migration up` (… new migrations), then restart `pnpm dev`. -->

-
