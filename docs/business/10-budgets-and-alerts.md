# §10 Budgets and spending insights

## A budget

- **Scope:** **overall** (all spending) or **one expense category**. "Don't count in totals"
  categories can't have a budget.
- **Period:** **monthly**, following the financial month (§9), or **weekly**, running from
  Saturday to Friday.
- **Cap:** an amount greater than 0.
- **Warning level:** a percentage of the cap, from 1 to 99 (default 80).
- **One of a kind:** a user can have only **one budget per scope, category and period**. A second
  one with the same three is refused with a friendly message.
- **Changes:** budgets can be created, edited and deleted. Deleting takes effect right away.

## Spend and status

- **Spend** = confirmed expenses that count in totals (§9) since the start of the current cycle.
  For a category budget, only that category counts.
- **Status:** worked out in whole piastres.

  | Status | When |
  |---|---|
  | **Over** | spend ≥ cap. Shows "over by X" |
  | **Warning** | spend ≥ warning level |
  | **OK** | otherwise. Shows "X remaining" |

  While spend is below the cap, the percentage never shows more than 99%.
- **Time left:** each budget shows how far through its cycle you are: "N days left", "N hours
  left" or "Ends today".
- **Matching the server:** the screen and the daily check use the same arithmetic, so the bar
  and the alert never disagree.

## Budget card on Home

- **Default:** off. It's turned on with a switch on the Budgets screen and stored on this device.
- **What it shows:** the overall budget, plus up to two budgets at risk, worst first. If none are
  at risk, it shows the two with the highest percentage. With no budgets, it shows nothing.
- **Tapping it** opens Budgets.

## The daily budget check

The check runs on the server once a day at 03:00 UTC, for every user who has at least one
budget.

1. **Work out spend** for the current monthly cycle (from the user's start day) and the current
   weekly cycle. "Don't count in totals" categories and paired transfers are left out.
2. **Give each budget at most one alert.** The most serious applies, in this order:
   - **exceeded**;
   - **reached**: exactly at the cap;
   - **approaching**: at or past the warning level;
   - **pace**: at least a quarter of the cycle has passed and the current rate would end above
     the cap.
3. **Insights.** These cover every category, budgeted or not, at most two a day, and at most one
   per category:
   - **Spike:** this month's spend in a category is at least 1.4× its usual amount for this
     point in the month. "Usual" is the average over up to the last 3 months, scaled to how far
     the month has gone. A spike needs at least E£ 200 and at least a quarter of the month gone.
     A category needs about 2 months of history.
   - **Frequency:** 4 or more transactions in the last 7 days, and at least 1.5× the usual
     weekly count.
4. **Never repeat an alert.** An alert is sent once per budget, kind and cycle. Insights are sent
   once per category, kind and month.
5. **One push per user per run.**
   - It lists up to three alerts, then "+N more", in the user's language, with category names.
   - Tapping it opens Budgets.
   - The push is sent **before** the alert is recorded as sent. A rare duplicate is better than
     a lost alert.
6. **Weekly recap.** On the first run of a new week (Saturday), a separate push lists every
   budget's percentage, highest first, showing up to four lines. It's sent once a week.
7. **Failures stay contained.** One user's failure never stops the run for the others. A user
   with no device still has their alerts recorded, so they aren't sent later.

Only the scheduled job can start the check. It proves itself with a secret that only the server
knows.
