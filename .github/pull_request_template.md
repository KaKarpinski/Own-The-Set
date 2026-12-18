<!--
Title: "Step N: <short summary>" (e.g. "Step 5: trainer exercises and plan editor").
Keep it short: one or two lines per item, no explanations of code that the diff already shows.
Drop a section when it has nothing to say.
-->

Split into sub-steps N.1–N.x in docs/plan-mvp.md (Polish), one commit each.

N.1 <Sub-step name>: <what it does, routes, key pieces>.
N.2 <Sub-step name>: <…>.

## Database

<New migrations, one line each, and what they do. RLS / security notes.>
pgTAP tests: <N> assertions in total. db:lint is clean.

## Notes

<Decisions, framework quirks, deviations from the plan, open questions for the trainer.>

## Checks

- pnpm check: lint, typecheck and <N> unit tests.
- pnpm db:test: <N> assertions.
- pnpm build.
- Playwright: <N>/<N>, desktop and mobile.
- Screens checked at 375 and 1440 px.

## Reviewer setup

<Commands to run before reviewing, e.g. pnpm exec supabase migration up (<N> new migrations), then restart pnpm dev.>
