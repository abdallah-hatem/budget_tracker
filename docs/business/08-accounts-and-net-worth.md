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
