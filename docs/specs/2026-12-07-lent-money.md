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
     share paid back, "Lent <date> · from <account>" or "Lent <date> · due <date>", and a "Got
     money back" button;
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
