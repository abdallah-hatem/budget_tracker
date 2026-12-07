# Recent changes

This folder holds the dated notes for every change to the business rules, **one file per
change**. Never use a single shared file: parallel branches that all append to the same file
conflict.

- **File name:** `YYYY-MM-DD-NNN-<slug>.md`, where NNN is a 3-digit counter for that day, for
  example `2026-12-08-001-sms-rule-income-type.md`.
- **Content:** what changed in business terms, which § files it touched, and why. Keep it to a
  few lines.
- **When to add one:** a change that alters behaviour updates its § file **and** adds its note
  here, in the same commit. The index line in `docs/BUSINESS_LOGIC.md` changes only if the
  section's scope changed.

## Baseline

The business doc was first written on 2026-12-07 by adopting the existing app at commit
`5062056` ("Count profit as income"). Everything before that date is described in the § files
as current behaviour, not as change notes. The history before adopt is in `git log` and
`docs/superpowers/`.
