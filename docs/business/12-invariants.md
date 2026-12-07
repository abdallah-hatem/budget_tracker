# §12 Invariants

These rules must never break. A change that breaks one is a bug, unless this file changes
first.

1. **Privacy between users.** A user only ever reads or changes their own data. Built-in
   categories, the gold price and the minimum version are read-only for everyone.
2. **Pending never counts.** Totals, balances, budgets, alerts, statistics and the widget count
   only confirmed transactions.
3. **Amounts are positive and in EGP.** Direction comes from the type.
4. **Exactly one default account per user.** New users always have one. Any transaction saved
   without an account lands in it.
5. **A transaction's category always exists.** Deleting a custom category moves its
   transactions to the matching "Other" category first. It never leaves them orphaned or deletes
   them.
6. **The same bank message is never saved twice**, by any route, even when two copies arrive at
   the same moment. **The time window never swallows a real repeated payment:** messages without
   a reference or time of day are only treated as copies within 10 minutes.
7. **Capture never loses a real payment for a side reason.** A failure in pairing, rules or
   notifications leaves the transaction saved and pending.
8. **A paired internal transfer is invisible to finances.** Both sides stay out of totals,
   balances, budgets, the widget and the list, and trigger no notification.
9. **"Don't count in totals" money is never spending.** Its money in counts as income only as
   recognised gain, and only when "Count profit as income" is on. Gain is never reversed, and a
   shortfall is never a loss.
10. **"Still invested" and "still to pay" are never netted against each other.**
11. **Budget alerts are sent at most once per budget, kind and cycle.** A budget gives at most
    one alert per run, and a user gets at most one alert push per run.
12. **The budget screen and the alert job agree.** They use the same thresholds and whole-piastre
    arithmetic.
13. **Original message text doesn't outlive confirmation.**
14. **The SMS key is never stored in readable form.** Only one key per user is active.
15. **A deleted account can't be used from the app.**
16. **The forced-update check never locks a user out because it failed.**
17. **Everything the user sees exists in English and Arabic**, and layouts mirror in Arabic. Known gaps are listed as Questions in the
    adopt spec.
18. **Loan money is never spending or income.** A transaction linked to a loan (lent, paid back,
    or the forgiveness offset) is left out of every total, budget, alert and insight, whatever
    its category and whatever the "Include not-counted" switch says. Only a forgiven remainder
    counts, as spending. The database refuses a loan whose repayments and forgiveness exceed
    what was lent. A loan only ever holds confirmed transactions: a pending item joins one only
    in the same write that confirms it (and clears its message text, rule 13).
