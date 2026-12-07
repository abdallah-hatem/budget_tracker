# Lent money — test scenarios (2026-12-07)

Blind scenarios written from `docs/specs/2026-12-07-lent-money.md` and the business docs (§3, §7,
§8, §9, §10, §12) only — no code was read. One automated test per scenario. Where the spec is
silent or ambiguous the scenario states the best reading and is flagged **SPEC GAP:** with the
question to settle before (or while) building.

## Shared fixture (unless a scenario says otherwise)

- One user, EGP only, financial month start day **1**, "Include not-counted" **off**,
  "Hide amounts" off.
- Accounts: **Main** (default, opening balance E£ 10,000.00) and **CIB** (opening E£ 5,000.00),
  no other transactions. Net worth (no gold) = E£ 15,000.00.
- An overall monthly budget, cap E£ 5,000.00, warning 80% — only where a scenario mentions it.
- "Today" is stated per scenario; dates are local.
- A second user **B** exists with their own data (for privacy checks).
- "Card shows" means: name · status tag · "E£ X left of E£ Y" · bar % · the "Lent … · from/due …"
  line · whether "Got money back" is offered.

---

## A. Lending

**1. Lend money moves the balance, not the totals.**
Given today is 2026-12-07 and no spending this month,
When the user lends Omar E£ 3,000.00 from Main, dated today, no due date,
Then Main = E£ 7,000.00, CIB = E£ 5,000.00, net worth = E£ 12,000.00;
and Home December "Spent this month" = E£ 0.00, breakdown empty, widget month spend = 0 and today = 0;
and Loans header "Still owed to you" = E£ 3,000.00, "Paid back" = E£ 0.00; Open (1) / Closed (0);
and the card shows "Omar · No due date · E£ 3,000.00 left of E£ 3,000.00 · bar 0% · Lent 7 Dec · from Main"
with "Got money back" offered.

**2. Default account is preselected.**
Given CIB is made the default account,
When the user opens the Lend sheet,
Then the account field shows CIB and the date field shows today; saving E£ 500.00 lowers CIB to
E£ 4,500.00 and leaves Main at E£ 10,000.00.

**3. Amount must be > 0.**
When the user tries to lend E£ 0.00, or a negative amount, or leaves the amount blank,
Then nothing is saved, no transaction is created, Main stays E£ 10,000.00.

**4. Friend name limits.**
When the friend name is empty / only spaces / 41 characters, the save is refused;
when it is exactly 40 characters or 1 character, it is saved.
SPEC GAP: are leading/trailing spaces trimmed before the 1–40 check, and is "Omar" vs "omar " the
same friend anywhere (e.g. grouping)? Best reading: trimmed, and no grouping — each loan stands alone.

**5. Lend more to the same friend = a second card.**
Given Omar owes E£ 3,000.00 (loan 1, lent 1 Dec, no due date),
When the user lends Omar E£ 1,000.00 more from CIB on 7 Dec,
Then there are 2 open cards named Omar (E£ 3,000.00 and E£ 1,000.00), header owed = E£ 4,000.00,
Main = E£ 7,000.00, CIB = E£ 4,000.00; repaying E£ 1,000.00 on loan 2 does not change loan 1.

**6. Lending with a due date.**
Given today is 2026-12-07,
When the user lends Sara E£ 2,000.00 from Main due 2026-12-31,
Then the card line reads "Lent 7 Dec · due 31 Dec" and the tag is "Due 31 Dec" (not amber: 24 days away).
SPEC GAP: with a due date the line shows "due <date>" instead of "from <account>", so the account
is only visible in the loan detail — intended? And the due date also appears in the tag (shown twice).

**7. Due date earlier than lend date.**
When the user lends with lend date 2026-12-07 and due date 2026-12-01,
Then best reading: the save is refused ("Due date can't be before the lend date").
SPEC GAP: the spec does not say whether this is refused or allowed (it would be instantly "Overdue · 6 days").

**8. Lend date in the past lands in that date's month — and still counts nowhere.**
Given today is 2026-12-07,
When the user lends E£ 800.00 from Main dated 2026-11-20,
Then Main = E£ 9,200.00, November and December Home totals are both unchanged (E£ 0.00),
and the loan transaction appears in the Transactions list under 20 Nov marked "Loan to <friend>".
SPEC GAP: is a future lend date allowed (e.g. 2026-12-20)? Best reading: refused, like a future repayment.

## B. Loans never count as spending or income

Fixture for 9–16: in December the user has Food & Drink E£ 1,000.00 (Main) and Salary income
E£ 20,000.00 (Main). Then lends Omar E£ 3,000.00 from Main (1 Dec) and Omar repays E£ 1,000.00
into CIB (5 Dec). Balances: Main = 10,000 − 1,000 + 20,000 − 3,000 = E£ 26,000.00; CIB = E£ 6,000.00.

**9. Home totals and breakdown.**
Then Home December Expenses = E£ 1,000.00 (only Food & Drink), Income = E£ 20,000.00 (only Salary);
no loan row in either breakdown; "Recent" may list the loan items but marked as loans.

**10. "Include not-counted" on changes nothing for loans.**
Given a custom "Don't count in totals" category Gameya has a E£ 500.00 expense in December, so the switch is visible,
When the user turns "Include not-counted" on,
Then December Expenses = E£ 1,500.00 (1,000 + Gameya 500) — **not** E£ 4,500.00;
Income = E£ 20,000.00 — **not** E£ 21,000.00; same in Statistics for "this month".

**11. Loans alone don't make the "Include not-counted" switch appear.**
Given December has only ordinary spending plus the loan and repayment (no flagged category items),
Then the "Include not-counted" switch and the "Not counted" card are not shown.

**12. Statistics.**
For range "this month", Expenses: total E£ 1,000.00, number of transactions 1, average E£ 1,000.00,
biggest E£ 1,000.00 (not the E£ 3,000.00 loan); Income: total E£ 20,000.00, count 1, biggest E£ 20,000.00.
The months-with-activity average is not raised by a month that only contains loan items.

**13. Budgets and budget alerts.**
Given an overall monthly budget cap E£ 3,500.00 (warning 80% = E£ 2,800.00),
Then budget spend = E£ 1,000.00, status OK, "E£ 2,500.00 remaining";
and the daily check sends no "approaching"/"exceeded" alert (the E£ 3,000.00 loan would have pushed it to 4,000).
Also: a loan is never offered as a budget scope.

**14. Widget.**
Given today is 5 Dec, the widget shows this month E£ 1,000.00, today E£ 0.00 (the repayment is not
spend, and the 1 Dec lend is not spend), and the top categories do not include a loan.

**15. Category view.**
The category the loan transactions sit in (if any) has no category view figure; Other expense's
year/month tiles for December show E£ 0.00 from loans.
SPEC GAP: which category do loan money-out / money-back transactions carry (a new built-in
"Loan" category in the categories table + seed + both category lists, or none)? Does it show in
any picker (manual add, edit, budgets, SMS rules, presets, Transactions filter)? Best reading: a
system category that is excluded from every picker and every total.

**16. Spending insights ignore loans.**
Given Food & Drink has a 3-month usual of E£ 1,000.00/month and the user lends E£ 5,000.00 three
times in 7 days,
Then no spike and no frequency insight is produced by the loans.

## C. Repayments

Fixture for 17–24: Omar was lent E£ 3,000.00 from Main on 2026-12-01, no due date. Main = 7,000.

**17. Partial repayments, as many as needed.**
When Omar repays E£ 1,000.00 into CIB (3 Dec), then E£ 500.00 into Main (5 Dec),
Then CIB = E£ 6,000.00, Main = E£ 7,500.00, net worth = E£ 13,500.00;
card "E£ 1,500.00 left of E£ 3,000.00", bar 50%; header owed E£ 1,500.00, paid back E£ 1,500.00;
history lists lent 1 Dec, +1,000 (3 Dec, CIB), +500 (5 Dec, Main); loan still Open.

**18. Exact final repayment closes the loan.**
Given E£ 1,500.00 is still owed,
When Omar repays E£ 1,500.00 on 7 Dec,
Then still owed = 0, tag "Paid back", loan moves to Closed (Open 0 / Closed 1), bar 100%,
the card offers no "Got money back".

**19. Over-repayment is refused (no partial save).**
Given E£ 1,500.00 is still owed,
When the user enters E£ 1,500.01,
Then the save is refused with a message, no income is created, balances unchanged, still owed E£ 1,500.00.

**20. Repayment amount must be > 0.**
E£ 0.00 and blank are refused; E£ 0.01 is accepted and leaves E£ 1,499.99 owed.

**21. Repaying a closed loan is impossible.**
Given the loan is Paid back,
When any route tries to add a E£ 1.00 repayment (e.g. a stale sheet still open, a retried request),
Then it is refused (still owed 0, anything > 0 exceeds it); balances unchanged.

**22. Double-tap on Save records one repayment.**
When the user taps Save on a E£ 1,000.00 repayment twice quickly,
Then exactly one income of E£ 1,000.00 exists; still owed E£ 2,000.00.
(Even if two arrive, the second must be refused when it would exceed what is owed.)

**23. Repayment date before the lend date.**
When the user records money back dated 2026-11-28 on a loan lent 2026-12-01,
Then best reading: refused.
SPEC GAP: the spec does not say; allowing it would put money back in a month before the money left.

**24. Link an existing confirmed income as a repayment.**
Given a confirmed "Transfer In" income of E£ 1,000.00 into CIB on 4 Dec (captured from SMS),
which currently counts in December Income (E£ 1,000.00),
When the user picks it under "Got money back",
Then no new transaction is created; CIB stays E£ 6,000.00 (not 7,000); still owed E£ 2,000.00;
December Income drops from E£ 1,000.00 to E£ 0.00; the item is marked "Loan from Omar" in Transactions.
And an income of E£ 3,500.00 offered as a link is refused (exceeds the E£ 3,000.00 owed).
SPEC GAP: which incomes does the picker list (how "recent"? excludes pending, paired transfers,
already-linked items, "Don't count in totals" categories?). Best reading: confirmed, not a paired
transfer, not already linked, any category.

## D. Linking an existing payment as the loan

**25. Linked payment becomes the loan — no double deduction.**
Given a confirmed InstaPay expense E£ 2,500.00 from CIB on 2026-12-03 in Other expense,
so CIB = E£ 2,500.00 and December spent = E£ 2,500.00,
When the user picks it in "Already in the app? Pick the payment" for friend Ali,
Then CIB stays E£ 2,500.00 (not E£ 0.00), December spent drops to E£ 0.00, budget spend drops by
E£ 2,500.00, the loan amount is E£ 2,500.00, lend date 3 Dec, account CIB.
SPEC GAP: when linking, can the user change the amount/date/account? Best reading: no — they are
the payment's; only name, due date and note are entered.

**26. Pending payments are not offered.**
Given a pending E£ 700.00 expense (not yet confirmed),
Then it is not in the picker. After it is confirmed it appears.

**27. A payment already linked is not offered twice.**
Given the E£ 2,500.00 payment is already Ali's loan,
Then it is not in the picker when lending to someone else; a forced attempt is refused.

**28. Linking an expense from a past month changes that month.**
Given the InstaPay E£ 2,500.00 was on 2026-11-15 and November spent was E£ 4,000.00,
When it is linked as a loan,
Then November spent becomes E£ 1,500.00, and November's Statistics/category view drop by the same.
SPEC GAP: is it intended that linking silently rewrites a closed month's totals (and a budget
alert already sent for it is not withdrawn)? Best reading: yes, the totals follow; alerts are not withdrawn.

**29. Linked payment's original category is remembered.**
Given the linked payment was in custom category "Transfers out" (expense),
Then after linking it is shown as "Loan to Ali" and no longer in "Transfers out" totals;
after the loan is deleted it is back in "Transfers out" with its amount/date/account untouched (see 43).

## E. Forgiveness

Fixture for 30–37: Omar lent E£ 3,000.00 from Main on 2026-12-01, repaid E£ 1,000.00 into CIB
on 2026-12-05. Main = 7,000, CIB = 6,000. Overall budget E£ 5,000.00 with E£ 3,500.00 spent in December.

**30. Forgive the rest: spending, no balance change.**
Given today is 2026-12-10,
When the user taps Forgive, confirms, keeps the default category "Other expense",
Then the loan is Closed with tag "Forgiven"; still owed = E£ 0.00;
Main = E£ 7,000.00 and CIB = E£ 6,000.00 (unchanged), net worth unchanged;
December spent = E£ 3,500.00 + E£ 2,000.00 = E£ 5,500.00, Other expense = E£ 2,000.00 on 10 Dec;
the budget is Over ("over by E£ 500.00") and the daily check sends one "exceeded" alert.
SPEC GAP: how is the forgiveness recorded so no balance moves — an expense with no account
(unassigned, which §8 says still counts in totals) or something else? Does it appear in the
Transactions list, and is it editable/deletable there?

**31. Forgive asks first; cancel does nothing.**
When the user taps Forgive and cancels,
Then the loan stays Open with E£ 2,000.00 owed and no spending is added.

**32. Chosen category.**
When the user forgives choosing Food & Drink,
Then Food & Drink December = +E£ 2,000.00, Other expense unchanged, a Food & Drink category budget counts it,
and Food & Drink's category view December tile and 10 Dec day include E£ 2,000.00.
SPEC GAP: does the forgive picker list custom expense categories (best reading: yes), "Don't count
in totals" categories (best reading: no — that would make the forgiven money never count), and
categories hidden everywhere (best reading: no)?

**33. Forgiveness lands in the month it was forgiven, not the lend month.**
Given the loan was lent 2026-11-20 and today is 2026-12-02,
When the user forgives the E£ 2,000.00 remainder,
Then November spent is unchanged and December spent includes E£ 2,000.00 dated 2 Dec.

**34. Forgiveness of a loan with nothing repaid.**
Given a E£ 750.50 loan with no repayments,
When it is forgiven,
Then spending = E£ 750.50 exactly; still owed 0; "Paid back" header unchanged.

**35. Forgiveness is not available on a closed loan; a second forgive does nothing.**
Given the loan is already Forgiven (E£ 2,000.00 spending recorded),
When a second forgive is attempted (double tap, stale screen, retry),
Then no second E£ 2,000.00 spending is created; December spent stays E£ 5,500.00.
Same for a Paid-back loan: forgiving it creates E£ 0.00 of spending — best reading: the action is hidden and refused.

**36. Forgiveness hidden from Home but counted elsewhere.**
Given Other expense is hidden from Home,
When E£ 2,000.00 is forgiven into Other expense,
Then Home spent and the widget exclude it, Statistics and the overall budget include it (§7 rules).

**37. Forgiveness is never "not counted".**
With "Include not-counted" off and on, December spent includes the E£ 2,000.00 forgiveness both times.

## F. Deleting and editing

**38. Delete a loan with created records only.**
Given Omar: lent E£ 3,000.00 from Main (created), repaid E£ 1,000.00 into CIB (created); Main 7,000, CIB 6,000,
When the user deletes the loan and confirms,
Then both transactions are removed, Main = E£ 10,000.00, CIB = E£ 5,000.00, net worth E£ 15,000.00,
the card is gone (Open count −1), header owed −E£ 2,000.00, Transactions no longer list them.

**39. Delete asks first; cancel keeps everything.**

**40. Delete a loan whose money-out was linked.**
Given Ali's loan was linked from the InstaPay E£ 2,500.00 expense from CIB in Other expense (3 Dec),
plus a created repayment of E£ 500.00 into Main,
When the loan is deleted,
Then the InstaPay expense remains, back in Other expense, dated 3 Dec, CIB, E£ 2,500.00 — and counts in
December spent again (+E£ 2,500.00); the E£ 500.00 repayment is removed (Main −E£ 500.00); CIB unchanged.

**41. Delete a loan whose repayment was linked.**
Given a linked "Transfer In" E£ 1,000.00 income into CIB was a repayment,
When the loan is deleted,
Then that income stays, back in Transfer In, and December Income rises by E£ 1,000.00; CIB unchanged by it.

**42. Delete a forgiven loan.**
Given the loan was forgiven with E£ 2,000.00 spending in Other expense (December spent 5,500),
When the loan is deleted,
Then best reading: the forgiveness spending is removed too (December spent back to E£ 3,500.00).
SPEC GAP: the spec lists only money-out and money-back records for deletion; confirm the forgiveness
record is deleted as well (otherwise orphaned spending remains).

**43. Linked records restore their original category, not a fallback.**
Given the linked expense was in custom category "Transfers out" which still exists,
Then after deletion it is in "Transfers out". If "Transfers out" was deleted while linked, it is in
"Other expense" (§12 rule 5).

**44. Edit name, due date, note only.**
When the user edits Omar → "Omar K.", due date none → 2026-12-20, note "rent help",
Then the card and history show the new values; amount, lend date, account and balances are unchanged.
SPEC GAP: removing a due date (back to "No due date") — allowed? Best reading: yes.

**45. Editing a loan transaction from the Transactions list.**
Given the E£ 3,000.00 money-out shows in Transactions as "Loan to Omar",
When the user tries to change its amount to E£ 2,000.00, or its type to income, or its category, or deletes it there,
Then best reading: amount/type/category edits are blocked (or sent to the loan screen), and deleting it is blocked.
SPEC GAP: the spec is silent. If an amount edit is allowed, what happens when it drops below what was
already repaid (e.g. repaid 2,500, edited to 2,000)? Still owed "never below 0" hides an over-payment.

## G. Status tags and ordering

**46. Status tags across dates.** Loan lent 2026-12-01, E£ 1,000.00, due 2026-12-20, nothing repaid:
| Today | Tag |
|---|---|
| 2026-12-01 | Due 20 Dec (normal colour, 19 days) |
| 2026-12-12 | Due 20 Dec (normal, 8 days) |
| 2026-12-13 | Due 20 Dec (**amber**, 7 days) |
| 2026-12-19 | Due 20 Dec (amber, 1 day) |
| 2026-12-20 | Due 20 Dec (amber) — not overdue |
| 2026-12-21 | Overdue · 1 day |
| 2027-01-20 | Overdue · 31 days |
SPEC GAP: is "within 7 days" inclusive of day 7? Is the due day itself "Due today"/amber or already
overdue? Is "Overdue · 1 day" singular? Best reading as in the table.

**47. Paid back / Forgiven override overdue.**
Given the loan is overdue 10 days and then fully repaid, the tag is "Paid back" (not overdue) and it
leaves the Home overdue count; same for Forgiven.

**48. Open ordering.** Today 2026-12-21. Open loans:
A overdue 12 days (due 9 Dec); B overdue 1 day (due 20 Dec); C due 23 Dec; D due 2027-01-05;
E no due date lent 2 Dec; F no due date lent 10 Dec.
Then order is A, B, C, D, E, F.
SPEC GAP: tie-breaks — two loans with the same due date, or two no-due-date loans with the same lend
date; and "no due date by lend date" — oldest first (best reading) or newest first?

**49. Closed ordering.** G paid back on 15 Dec (final repayment dated 15 Dec), H forgiven 18 Dec,
I paid back 3 Dec. Closed list: H, G, I.
SPEC GAP: is the close date of a paid-back loan the date of the final repayment (as entered/backdated)
or the moment it was recorded?

**50. Open / Closed counts.** With the 6 open loans of 48 and the 3 closed of 49 the filter reads
"Open 6" and "Closed 3"; switching the filter shows only that group. Fully repaying B moves the counts to 5 / 4.

## H. Headers and Home "Owed to you"

**51. Header math across open and closed loans.**
Given loan 1 E£ 3,000.00 repaid E£ 1,000.00 (open); loan 2 E£ 500.00 repaid E£ 500.00 (closed);
loan 3 E£ 2,000.00 repaid E£ 400.00, rest forgiven (closed),
Then "Still owed to you" = E£ 2,000.00; "Paid back" = E£ 1,000.00 (open loans only, per spec).
SPEC GAP: "Paid back" excluding closed loans means the figure drops when a loan is paid off — is that
intended, or should it be all-time?

**52. Home row visibility.**
Nothing owed → no "Owed to you" row on Home (also with only closed loans).
Owed E£ 2,000.00 with 0 overdue → "Owed to you E£ 2,000.00", no overdue count.
Owed E£ 2,000.00 + E£ 1,000.00 with one overdue → "E£ 3,000.00 · 1 overdue". Tapping it opens Loans.
SPEC GAP: is the Home row shown in every Home month, or only the current one? Best reading: always,
independent of the selected month. With "Hide amounts" on, the total is masked (count still shown?).

**53. Settings entry.** Settings → "Lent money" opens the Loans screen, even with no loans (empty state).

## I. Arithmetic, pending, privacy

**54. Whole-piastre arithmetic.**
Lend E£ 0.30; repay E£ 0.10 then E£ 0.20 → still owed exactly E£ 0.00, loan closes "Paid back"
(never "E£ 0.00 left" while open, never 0.0000000001). Then a further E£ 0.01 is refused.
Lend E£ 100.00; repay 33.33, 33.33, 33.33 → E£ 0.01 owed, loan stays Open, bar 99% (not 100%);
repay E£ 0.01 → closed. Repay E£ 0.02 instead → refused.
Header "Still owed" over loans of 0.10, 0.20 and 0.30 (nothing repaid) = E£ 0.60 exactly.

**55. More than two decimals.**
When the user enters E£ 100.005 for a lend or a repayment,
Then best reading: input allows at most two decimals (or rounds to E£ 100.01 before saving), and
comparisons with what is owed use the stored two-decimal value.
SPEC GAP: refuse or round?

**56. Pending items never count toward loans.**
Given a pending SMS income of E£ 1,000.00 matching Omar's repayment,
Then still owed is unchanged and it isn't offered in the link picker until confirmed.
If a linked transaction could somehow be set back to pending, best reading: not possible.

**57. Privacy.** User B cannot see, open, repay, forgive, edit or delete user A's loans, and B's Home
shows no "Owed to you" from A's loans; picking A's transaction id in a link request is refused.

**58. Deleting the account a loan used.**
Given Omar's loan left from CIB and CIB is deleted,
Then the loan and its transactions remain (now unassigned), still owed unchanged, the card line
shows best reading "from —" / no account.
SPEC GAP: what does "from <account>" show for a deleted account, and can new repayments target it? (No.)

## J. The life of one loan over time

Fixture: start day **1**, Main 10,000, CIB 5,000. December spending otherwise E£ 1,000.00 Food & Drink
paid from Main on 2 Dec (so Main = E£ 9,000.00 before the loan).

**59. Created (today 2026-12-07).**
Lend Omar E£ 3,000.00 from Main, due 2026-12-20.
Card: "Omar · Due 20 Dec (normal) · E£ 3,000.00 left of E£ 3,000.00 · 0% · Lent 7 Dec · due 20 Dec";
actions: Got money back, Forgive, Edit, Delete. Home: "Owed to you E£ 3,000.00", no overdue.
Main E£ 6,000.00. December spent E£ 1,000.00.

**60. Partly repaid (today 2026-12-15).**
Omar repays E£ 1,000.00 into CIB. Card: "Due 20 Dec" **amber** (5 days), "E£ 2,000.00 left of
E£ 3,000.00", 33%. Header owed 2,000 / paid back 1,000. Home "Owed to you E£ 2,000.00".
CIB 6,000. December Income unchanged (E£ 0.00). Second tap on Save → one repayment only (scenario 22).

**61. Due date passes (today 2026-12-21).**
Card tag "Overdue · 1 day", card sorts first among open loans. Home "Owed to you E£ 2,000.00 · 1 overdue".
Nothing else changes (no money moves, no spending, no alert).

**62. Next month starts (today 2027-01-03).**
Tag "Overdue · 14 days". January Home spent E£ 0.00 (the loan does not carry into January),
December spent still E£ 1,000.00. Home row "Owed to you E£ 2,000.00 · 1 overdue" in January.

**63a. … then paid in full (2027-01-05).** Omar repays E£ 2,000.00 into Main.
Loan Closed, tag "Paid back", 100%, no "Got money back"/Forgive; Main E£ 8,000.00, CIB E£ 6,000.00, net worth
E£ 14,000.00 (original 15,000 minus the real E£ 1,000.00 spending only).
Home row disappears. Header owed 0, paid back 0 (open-only rule). January Income E£ 0.00.
Second tap (stale "Got money back" E£ 2,000.00) → refused, balances unchanged.

**63b. … or forgiven (2027-01-05).** Forgive with "Other expense".
Loan Closed "Forgiven"; January spent = E£ 2,000.00 (Other expense, 5 Jan); December still E£ 1,000.00;
Main E£ 6,000.00, CIB E£ 6,000.00 unchanged (net worth E£ 12,000.00). Home row disappears. Second forgive → nothing, January stays E£ 2,000.00.

**63c. … or deleted (2027-01-05).** Delete and confirm.
Main back to 10,000 − 1,000 = E£ 9,000.00, CIB back to E£ 5,000.00; no December or January total changes;
card and both transactions gone; Home row disappears. A second delete (stale screen) is a no-op, not an error that touches other data.

**63d. … or forgiven then deleted.** After 63b, delete: January spent back to E£ 0.00 (see SPEC GAP in 42),
balances as in 63c.

**64. Same life with a custom month start day 25.**
Start day 25 ("December" = 25 Dec – 24 Jan). Lend E£ 3,000.00 on 2026-12-20 (month "November"),
repay E£ 1,000.00 on 2026-12-26 (month "December"), forgive the E£ 2,000.00 rest on 2027-01-24.
Then the forgiveness counts in **December** (25 Dec–24 Jan) month spent; forgiving instead on
2027-01-25 puts it in **January**. November and December totals never include the lend or repayment.
A forgive at 23:59 local on 24 Jan lands in December on Home; the server budget check (UTC midnight,
§9 inferred) must agree for the budget cycle.
SPEC GAP: Egypt is UTC+2 — a forgive at 01:00 local on 25 Jan is 23:00 UTC 24 Jan; which cycle does
the daily budget check put it in? (Same open question as the adopt spec's UTC cycles.)
