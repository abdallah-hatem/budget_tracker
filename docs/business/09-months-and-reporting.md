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
5. It isn't loan money (§8 "Lent money"): money lent, money paid back and the forgiveness offset
   never count — on Home, in Statistics, the category view, budgets, the daily budget check,
   the widget, the "Not counted" card and gain recognition — and the "Include not-counted"
   switch does not bring them back. A forgiven remainder **does** count, as spending in the
   category the user picked, in the month it was forgiven. The Transactions day subtotal also
   leaves loan money out.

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
  - Tap the chevron at the end of a category row to open its **category view** (below).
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
- **Open a category:** with one category selected, an "Open <category>" link opens its
  category view.

## Category view

One category, a year at a time, then one month as a day calendar. Opened from Home (the
chevron on a category row) or Statistics (the "Open <category>" link).

- **Which money is the figure:**
  - an expense category: its confirmed expenses;
  - an income category: its confirmed income;
  - a "Don't count in totals" category (§7): money **out** is the figure. Each month also shows
    the money **in** and the **profit** recognised that month by the gain rule (§7). With
    "Count profit as income" off, there is no profit line.
  - Pending items and paired transfers never count. Categories hidden from Home still show.
- **Months and days** use the financial month and local midnight, exactly as Home, so a month
  here always equals Home's figure for that category and month. Amounts are compared in whole
  piastres.
- **The year screen:**
  - a year switcher, back to the year of the category's first transaction and never past the
    current year;
  - the year's total ("Spent in", "Received in" or "Out in");
  - the **average per month**, over **complete** months only: not the current, unfinished
    month, and not months before the category's first transaction;
  - the monthly budget, if the category has one (monthly category budgets only);
  - twelve month tiles, shaded by amount relative to the year's highest month. Future months
    are dim and can't be opened. The current month says "so far";
  - the selected month's card: the change against the previous month, budget used and left,
    the number of payments and their average, and the top 3 "where it went" (grouped by the
    note, ignoring case and spaces at the ends);
  - "Your year": the highest month, the lowest complete month, and how many months went over
    budget.
- **Current month comparison:** the unfinished current month is compared with the **same
  number of days** at the start of the previous month ("than the first 10 days of May").
  Complete months are compared whole. If the previous period had nothing, no percentage is
  shown.
- **Budgets in this view:**
  - a budget counts only from the financial month it was **created** in. Earlier months show
    no budget and never count as over;
  - spend equal to the cap is **over** (§10) and reads "Budget reached", never "0 left".
- **The month screen:** the month's total, payments and "days with spend", a calendar with the
  week starting **Saturday**, each day shaded by amount (future days dim), a card listing the
  tapped day's transactions, the top 5 "where it went", and habits: the biggest day, days with
  nothing, the average payment. It opens on today, or on the biggest day of a past month, and
  never shows a month that hasn't started or one before the first transaction.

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
