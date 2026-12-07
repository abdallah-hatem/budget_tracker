# Masareef — business logic (index)

This file is the source of truth for **what Masareef is and how it behaves now**. It was
written on 2026-12-07 by surveying the code in place ("adopt"). Each section lives in its own
file. Before a task, read this index, then only the sections the task touches. "§N" in a brief,
commit or code comment means the file listed for §N below.

Business terms only: no table, endpoint or component names.

## Markers

| Marker | Meaning |
|---|---|
| *(unmarked)* | **DECIDED** — the code does this plainly, and it's treated as intended |
| **(inferred)** | The code implies this rule, but nobody has stated it. Confirm it before relying on it |
| **OPEN** | A known undecided point. Behaviour that looks unintended is **not** written here; it's a Question in `docs/specs/2026-12-07-adopt.md` |
| **GUESS** | A best guess, pending an answer from the user |

## Sections

| § | File | Covers |
|---|---|---|
| 1 | [docs/business/01-the-business.md](business/01-the-business.md) | What Masareef is, for whom, how it earns money (it doesn't), the screens at a glance |
| 2 | [docs/business/02-roles-and-access.md](business/02-roles-and-access.md) | User, visitor and operator; data isolation; sign-up, sign-in and verification; account deletion; SMS keys |
| 3 | [docs/business/03-money.md](business/03-money.md) | EGP only, positive amounts, rounding, whole-piastre comparisons, display, balance and net-worth formulas |
| 4 | [docs/business/04-transactions-and-capture.md](business/04-transactions-and-capture.md) | The transaction; voice, typed and manual capture; AI rules; the Added card and undo; editing; the transactions list |
| 5 | [docs/business/05-sms-auto-capture.md](business/05-sms-auto-capture.md) | The iOS Shortcuts action; the intake pipeline (filters, dates, de-duplication, AI kinds); keyword rules; InstaPay pairing; review notifications |
| 6 | [docs/business/06-pending-review.md](business/06-pending-review.md) | Confirm, edit, reject and confirm all; notification actions; quick-action presets; retrying lost actions; the badge |
| 7 | [docs/business/07-categories.md](business/07-categories.md) | Built-in and custom categories; hide everywhere and hide from Home; "Don't count in totals"; gain recognition; "Count profit as income"; the "Not counted" card; the "Include not-counted" switch |
| 8 | [docs/business/08-accounts-and-net-worth.md](business/08-accounts-and-net-worth.md) | Accounts, the single default, balances, add money, deletion; lent money (loans, repayments, forgiveness); gold holdings, price and value; net worth |
| 9 | [docs/business/09-months-and-reporting.md](business/09-months-and-reporting.md) | Month start day; what counts in a total; Home; Statistics; the category view; the iOS widget |
| 10 | [docs/business/10-budgets-and-alerts.md](business/10-budgets-and-alerts.md) | Budgets (scope, period, cap, warning level); statuses; the Home card; the daily check: alerts, insights, de-duplication, weekly recap |
| 11 | [docs/business/11-settings-privacy-and-app.md](business/11-settings-privacy-and-app.md) | Language and right-to-left; Hide amounts; AI data handling; per-device settings; forced update; over-the-air updates; Settings layout |
| 12 | [docs/business/12-invariants.md](business/12-invariants.md) | Rules that must never break |
| 13 | [docs/business/13-scope.md](business/13-scope.md) | What's built, what's planned on other branches, what's deliberately left out |

**Dated change notes:** [docs/business/recent-changes/](business/recent-changes/00-recent-changes.md)
holds one file per change.

## Related

- **The look:** [docs/DESIGN.md](DESIGN.md).
- **The adopt survey,** with open Questions and the test baseline:
  [docs/specs/2026-12-07-adopt.md](specs/2026-12-07-adopt.md).
- **Older feature specs and plans:** `docs/superpowers/`. These are historical; this index wins
  where they differ.
