# Lent money — feature spec (2026-12-07)

The owner's words: "I lend my friend money I want a section for that to save it." He picked
mockup **B · Loan cards** (canvas: https://claude.ai/artifact/SJJvMudhhmpTf9hh1BLmv5, board
`Cards.dc.html`). English only (no Arabic strings, no RTL work).

## What the user can do

1. **Lend money.** Friend's name, amount (EGP, > 0), date (default today), the account the money
   left (default: the default account), an optional due date, an optional note.
   - **Or link a payment already in the app** (for example an InstaPay transfer captured from SMS):
     the Lend sheet offers "Already in the app? Pick the payment", listing recent confirmed
     expenses. Picking one turns that payment into the loan; nothing new is created, so the money
     never leaves the account twice.
2. **Lend more to the same friend** — each lend is its own loan card.
3. **Record money back** ("Got money back") on a loan: amount (> 0, at most what is still owed),
   date, the account it went into. Partial repayments, as many as needed. Can also link an
   existing confirmed income the same way.
4. **Forgive the rest** of a loan (asks first): the loan closes; the unpaid remainder counts as
   spending in the month it was forgiven. The account balance does not change.
5. **Edit** a loan (name, due date, note) and **delete** a loan (asks first; deletes its
   money-out and money-back records, except records that were linked from existing payments —
   those go back to being ordinary transactions in their original categories).
6. **See loans** on the Loans screen (mockup B):
   - top: "Still owed to you" (sum of what is left on open loans) and "Paid back" (sum of all
     repayments on open loans);
   - Open / Closed filter with counts. A loan is **closed** when fully paid back or forgiven;
   - one card per loan: friend's name, a status tag, what's left "of" the amount lent, a bar of the
     share paid back, "Lent <date> · from <account>" (the due date lives in the tag only), and a
     "Got money back" button;
   - status tag: **Overdue · N days** (due date passed and money still owed), **Due <date>**
     (amber when due within 7 days), **No due date**, **Paid back**, **Forgiven**;
   - open loans ordered: overdue first (most overdue first), then by due date, then no due date by
     lend date; closed loans by the date they closed, newest first;
   - tapping a card opens the loan: its history (lent, each repayment, forgiveness) and its actions.
7. **Ways in:** Settings → "Lent money" row, and a small "Owed to you" row on Home shown only when
   something is owed (shows the total and an overdue count).

## Money rules

- **Lending is not spending; money back is not income.** Loan money never counts in Home totals,
  the breakdown, Statistics, the category view, budgets, budget alerts or the widget — even with
  the "Include not-counted" switch on.
- **Account balances do move**: money out of the chosen account when lending, into the chosen
  account when paid back (the money really moved). Net worth therefore drops by the loan; the Loans
  screen shows what is owed separately.
- **Forgiveness** turns the unpaid remainder into spending dated the day it was forgiven, in an
  expense category the user picks in the forgive dialog (default "Other expense"), with no change
  to any account balance. It counts in totals, Statistics, budgets and alerts like any spending.
- **Still owed** = amount lent − money back − amount forgiven, never below 0. Repayment beyond what
  is owed is refused.
- **Whole-piastre arithmetic** (§3).
- Pending items never count (§12 rule 2); loans only use confirmed transactions.
- Loan transactions still appear in the Transactions list, marked as a loan to/from the friend.

## Data (decided by the builder, within these limits)

- A loan belongs to one user (RLS, §12 rule 1). Friend name is free text (1–40 chars); no contacts
  access.
- Loan money in/out are real transactions linked to the loan, so balances stay correct with no
  change to the balance formula.
- Migration number: **0027** (checked unused on every branch).

## Decisions on the blind scenarios' spec gaps (2026-12-07, decided by the main session)

Numbers refer to the SPEC GAP list in `2026-12-07-lent-money-scenarios.md`.

1. Friend name is trimmed before the 1–40 check. Names are display text only; nothing groups by name.
2. Card meta line is always "Lent <date> · from <account>"; the due date shows only in the tag.
3. A due date before the lend date is refused. A lend date in the future is refused (today or earlier).
4. Loan category: builder's call, but it is hidden from every picker (manual add, edit, budgets, SMS
   rules, presets) and from the Transactions category filter.
5. A repayment dated before the lend date is refused; so is one in the future.
6. Link pickers show the last 60 days of confirmed transactions of the right type, excluding pending,
   paired internal transfers, ones already linked to a loan, and "Don't count in totals" categories.
7. A linked payment's amount, date and account come from the payment and can't be changed in the loan.
8. Linking a past-month payment changes that month's totals. Intended. Alerts already sent stay sent.
9. Forgiveness: builder's design, no balance change. It shows in Transactions as "Forgiven — <name>".
10. Forgive picker: built-in and custom expense categories, minus "Don't count in totals" ones and ones
    hidden everywhere. Default Other expense.
11. Deleting a forgiven loan deletes its forgiveness spending too.
12. Editing can clear the due date (back to "No due date").
13. Loan-linked transactions (and forgiveness) are read-only in the Transactions edit sheet except the
    note; it shows "Part of a loan — open loan". Changes go through the loan screen, where a single
    repayment can be deleted (asks first). Amount/type/category/delete are not offered from Transactions.
14. "Due soon" amber = due within the next 7 days, day 7 included. On the due day: "Due today" (amber).
    Overdue starts the day after: "Overdue · 1 day" (singular), "Overdue · N days".
15. Ties: then older lend date first, then created first. No-due-date loans: oldest lend first.
16. A paid-back loan's close date = the entered date of the final repayment; forgiven = the forgive date.
17. "Paid back" tile = all-time repayments across every loan (open and closed).
18. Home's "Owed to you" row is current state, shown in every month view while anything is owed. With
    "Hide amounts" on, the amount is masked and the overdue count still shows.
19. Amounts follow §3's existing input rule (same as other amount fields); more than 2 decimals is refused.
20. Account deleted: the line reads "from a deleted account".
21. Forgiveness is an ordinary expense to budgets: it follows whatever cycle logic budget-check already
    uses (no new rule).

## 2026-12-08 — pending items and closable sheets

The owner, after the first OTA: "when I press already in the app it opens a sheet that I can't
close, also I would like the option to add a pending transaction right to the loans".

### Bug: loan sheets couldn't be closed

The loan sheets (Lend, Got money back, Edit, Forgive) closed only by tapping the backdrop, and a
long "Already in the app?" list grew the sheet until the backdrop was almost gone.

- Every loan sheet has a 44pt close (×) in its header, on the right (as the capture "Added"
  card), labelled "Close". The header stays put while the body scrolls.
- The sheet's top stays at least the status-bar inset + 48pt below the top of the screen, so
  the backdrop is always there to tap.
- Pick lists: "Enter it manually instead" is the first thing in the list; then the 20 most recent
  payments; "Show more" reveals 20 more at a time.
- The whole class: every other `<Modal>` sheet without a close control got the same ×
  (the transaction edit sheet in Pending / Transactions / the capture card, the loan-row edit
  sheet, the month picker). A static test fails if any `<Modal>` in app/ or src/ renders no
  close control (`SheetCloseButton`, or a testID ending in -close / -cancel / -dismiss);
  exceptions are allow-listed with a reason (only the one-time mic tooltip, which is a
  tap-anywhere overlay, not a sheet).

### Feature: put a pending item straight into a loan

Decisions (owner, 2026-12-08 — these replace decision 6's "excluding pending"):

1. **Pick lists include pending items.** Lend's list (expenses) and Got money back's (income)
   also show pending items of the right type, tagged "Pending". The other exclusions are
   unchanged: last 60 days, no paired internal transfers, nothing already linked to a loan, no
   "Don't count in totals" categories.
2. **Linking a pending item confirms it in the same step**, exactly as Confirm does (§6): status
   becomes confirmed and the original message text is cleared (§12 rule 13). It leaves the
   Pending list and the badge. A loan still never holds a pending row.
3. **From the Pending screen**, each item a pick list could offer gets "Add to loans":
   - an expense opens Lend with that item already picked, for a new loan;
   - an income opens a short chooser of open loans (friend's name + what's left), then Got money
     back with the item already picked;
   - no open loans: it says so and offers nothing else;
   - loans the item can't fit (more than is owed, dated before the lend) are shown disabled with
     the reason; if none fit, it says so. The chooser and the form share ONE sheet (iOS won't
     present a second Modal while the first is dismissing);
   - a stale copy (the item re-categorised or confirmed since it was picked) is refused, never
     linked with old values.
   Cancelling at any step leaves the item pending and untouched (nothing is written before Save).
4. **Database: migration 0028** (`0028_loans_link_pending.sql`; 0027 is live and untouched).
   `create_loan` may link a pending expense, confirming it and clearing `raw_text` in the same
   UPDATE; the loan guard allows a pending row to get a `loan_id` only in the UPDATE that sets
   `status = 'confirmed'`, still refuses one that stays pending, and nulls `raw_text` on any loan
   row. Every 0027 guard (trigger names and order, delete guard, cascades, `app.deleting_loan`,
   the `user_id` default) is unchanged. The repayment link is a plain UPDATE from the app that
   sets `status = 'confirmed'` and `raw_text = null` with the link.
5. English strings only (`loans.*`; `ar` reuses the English).

**Rollout order:** run 0028 on production **before** shipping the JS by OTA. Against 0027 alone,
linking a pending expense from Lend is refused ("That payment can't be picked"); the repayment
path already works on 0027.
