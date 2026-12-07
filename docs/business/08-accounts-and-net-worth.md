# §8 Accounts, gold and net worth

## Accounts

An account is a wallet, a bank account or a card the user keeps money in.

- **What an account has:** a name (1–40 characters), an opening balance (0 if left blank) and the
  currency EGP.
- **The default account.** Every user always has **exactly one default account**. It starts as
  "Main". Any new transaction that doesn't name an account goes to the default account: SMS,
  voice, typed and manual entries all do.
- **Making a different account the default** takes the default away from the old one in the same
  step.
- **Balance** = opening balance + confirmed income − confirmed expenses in that account.
  - Pending items don't count.
  - Paired internal transfers don't count either (§5).
  - "Don't count in totals" categories **do** affect balances, because that money really moved
    **(inferred)**.
- **Actions** (Settings → Accounts):
  - add an account;
  - edit its name and opening balance;
  - make it the default;
  - **Add money**: records a confirmed "Transfer In" income for today;
  - delete it.
- **Deleting an account:**
  - The user is asked to confirm first.
  - **The default account can't be deleted.**
  - Its transactions are kept, still count in totals, and become unassigned.
- **Moving a transaction:** the edit sheet can move it to another account (§4).

## Lent money

Money the user lends a friend is still the user's money. It is tracked on its own screen
(Settings → Lent money, or Home's "Owed to you" row, which shows only while something is owed)
and **never counts as spending or income** (§9, §12).

- **A loan has:** a friend's name (trimmed, 1–40 characters), the amount lent (more than 0, at
  most two decimals — more is refused, not rounded), the account it left, the lend date (not in
  the future), an optional due date (not before the lend date) and an optional note.
- **Ways in:** record new money lent (a confirmed expense from an account), or link a payment
  already captured (last 60 days, confirmed **or pending**, not a paired transfer, not already
  linked, not a "Don't count in totals" category). A linked payment is moved to the hidden "Loan"
  category and remembers its original category. **Linking a pending item confirms it** in the
  same step, exactly as Confirm on the Pending screen does (§6): its original message text is
  cleared and it leaves the Pending list. A loan never holds a pending item. Pending items can
  also be sent here straight from the Pending screen ("Add to loans", §6).
- **Pick lists:** "Enter it manually instead" sits at the top; the 20 most recent payments show
  first (pending ones tagged "Pending"), and "Show more" reveals 20 more at a time.
- **Money back:** the same two ways, as income. A repayment can't be more than what is still
  owed, can't be on a closed loan, can't be dated before the lend date or in the future.
- **Still owed** = lent − paid back − forgiven, in whole piastres. The loan closes at exactly 0.
- **Balances:** lending takes money out of the account and repayments put it back, exactly like
  any transaction. Net worth therefore drops by what is lent; the Lent money screen shows what is owed.
- **Forgiving** the rest turns the unpaid amount into spending in a category the user picks
  (Other expense by default; a "Don't count in totals" category can't be picked). It is dated
  the day it is forgiven and does **not** change any account balance: it is stored as the
  expense plus a hidden, never-counted offset of the same amount on the same account.
- **Tags:** "Due <date>" (amber from 7 days before), "Due today", "Overdue · N days", "No due
  date", "Paid back", "Forgiven". Open loans sort by due date (no due date last); closed loans by
  the day they closed, newest first. The "Paid back" figure is all-time.
- **In Transactions** loan rows read "Loan to <name>", "Paid back by <name>", "Forgiven —
  <name>". They are read-only there except the note; amounts, dates and deletion are changed on
  the loan.
- **Deleting a loan** deletes the transactions it created (including any forgiveness spending)
  and returns linked payments to their original category (or Other if that category is gone).
  A single repayment can be removed on the loan screen while the loan hasn't been forgiven;
  after forgiveness the repayments are fixed (removing one would reopen the loan with nothing
  left to forgive). The money out and the forgiveness go only with the whole loan.
## Gold

- **What a holding is:** a karat (24, 21 or 18; 21 is the default), a weight in grams (more than
  0, up to three decimals) and an optional label.
- **The price:**
  - Egypt's selling price per gram for each karat, read from a public gold-price site.
  - It's cached for about an hour.
  - If the site can't be reached, the last known price is shown and marked as outdated.
- **Value of a holding** = grams × the price for its karat.
- **Net worth** = the sum of every account balance + the total value of all gold. It's shown in
  the Gold section.
- **Deleting a holding** takes effect right away.
