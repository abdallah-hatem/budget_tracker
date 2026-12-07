# §9 Financial months and reporting

## The financial month

- **Start day.** The user picks the day their month starts, from **1 to 28** (default 1). The
  limit is 28 so that every month has that day. For example, with a start day of 25, "June"
  runs from 25 June to 24 July.
- **Where it applies:** Home, Transactions, Statistics, budgets (§10) and the widget all use
  this month.
- **Storage:** the choice is kept on the device and copied to the user's profile, so the daily
  budget check uses the same day.
- **Time zone:** on the phone, months begin at local midnight. Budget cycles and the server's
  budget check use UTC midnight **(inferred)** (see the adopt spec's Questions).

## What counts in a total

A transaction counts in a total only when **all** of these are true:

1. It is **confirmed**. Pending items never count.
2. It isn't one side of a paired internal transfer (§5).
3. Its category isn't "Don't count in totals" (§7), unless it's a recognised gain or the
   "Include not-counted" switch is on.
4. On Home and in the widget only: its category isn't hidden from Home (§7).

## Home

- **The month.** The current financial month by default. The user can move with arrows or a
  month picker.
- **Expenses or income.** A toggle switches between the two.
- **The headline total** is "Spent this month" or "Income this month".
- **The "Include not-counted" switch** sits under the total when the month has flagged items
  (§7).
- **Optional budget card** (§10) and the **"Not counted" card** (§7).
- **Breakdown.** A donut chart and a ranked list by category.
  - Tap a category to open Transactions filtered to it.
  - Long-press a category to hide it from Home.
- **Recent.** The five most recent items, not counting paired transfers.
- **Hide amounts.** An eye button hides every amount (§11).

## Statistics

- **Range:** this month, the last 3, 6 or 12 months, or all time. Ranges are counted in
  financial months, ending with the current one.
- **Expenses or income,** and optionally one category.
- **Figures:**
  - total;
  - number of transactions;
  - average per transaction;
  - the biggest transaction;
  - the average per month, worked out over the months that had any activity **(inferred)**;
  - the highest-spending category and the lowest;
  - a monthly trend chart.
- **What counts:** the same rules as Home, including gain and the "Include not-counted" switch.
  Categories hidden from Home are **not** removed here.

## The iOS widget

- **What it shows:**
  - this financial month's spend;
  - today's spend;
  - the top three expense categories, with bars sized against the largest;
  - buttons to add by voice or by typing.
- **What counts:** the counting rules above. It never includes "not counted" money, and it leaves
  out categories hidden from Home.
- **Language:** follows the app's language, including right-to-left.
- **When it refreshes:**
  - after the month's data loads;
  - after any change;
  - on returning to the app;
  - when the language, the categories hidden from Home or a category's counting switch changes.
- **On sign-out:** the widget is blanked.
- **Updates:** it's part of the app binary, so it can only change with a new store build.
