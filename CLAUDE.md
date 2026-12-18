@AGENTS.md

# Project rules

These are the rules for writing code and working with this repo. They apply to every agent and contributor.

## Language

- Write everything in English: code comments, identifiers, commit messages, PR descriptions, docs, and context files (CLAUDE.md, AGENTS.md, plans, notes).
- Write in English even when the conversation with the user is in Polish.
- Exception: `docs/plan-mvp.md` stays in Polish as it is. Don't translate it.
- Some existing code and config comments are in Polish. When you edit a line or block that has one, translate that comment to English. Don't translate whole files that are otherwise unrelated to your change.
- User-facing UI copy follows the product's chosen locale, not this rule.

## Pull requests

- PR descriptions follow `.github/pull_request_template.md`: title "Step N: …", one short entry per sub-step, then Database, Notes, Checks and Reviewer setup. Keep entries to one or two lines; drop empty sections.
