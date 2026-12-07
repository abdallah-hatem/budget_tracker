# §7 Categories

Every transaction has exactly one category. Each category has:

- an English name and an Arabic name;
- a kind: expense or income;
- an icon;
- a colour.

## Built-in categories

Built-in categories are shared by every user, and nobody can change or delete them.

- **Expense:** Food & Drink, Groceries, Transport, Clothes, Bills & Utilities, Health,
  Entertainment, Sports, Education, Home, Travel, Shopping, Other expense.
- **Income:** Salary, Transfer In, Gift, Refund, Other income.

"Other expense" and "Other income" are the fallbacks. They're also where a deleted custom
category's transactions go.

## Custom categories

- **Who sees them:** only the user who created them. A user can make as many as they like.
- **Fields:**
  - one name, used in both languages;
  - kind;
  - icon;
  - colour;
  - the two switches below.
- **Deleting one** asks first. Its transactions are moved to "Other expense" or "Other income"
  to match its kind. Budgets on it are deleted with it.
- **The AI is told about them** and can file captures and SMS items under them (§4, §5).

## Hiding categories

There are two different ways to hide a category. Both are stored on this device only.

| | **Hide everywhere** | **Hide from Home** |
|---|---|---|
| **How** | Settings → Categories, tap a built-in category | Long-press a category on the Home breakdown |
| **Applies to** | Built-in categories | Any category on Home |
| **Effect** | Removed from every category picker: manual add, edit, budgets, SMS rules, quick-action presets and the Transactions filter. A transaction that already uses it still shows it | Removed from the Home totals and breakdown, and from the widget **(inferred)**. Statistics and budgets still count it |

## "Don't count in totals"

This is a switch on a **custom** category. It's for money that is **moved, not spent or earned**,
such as investments, savings, a savings circle (gameya), or stock bought to resell.

- **Its transactions are still listed** everywhere: Transactions, Pending, and Home's recent
  items.
- **Its money out never counts as spending.** It isn't counted in Home totals, the breakdown,
  Statistics, budgets, budget alerts or the widget.
- **Its money in never counts as income, except for gain.** Only the gain counts (below).
- **Pickers:** it appears in both the expense and the income pickers, so a payout can be filed
  in the same category as the payment. It's left out of the budget picker, because a budget on
  it would always read 0.

### Gain recognition ("Count profit as income", on by default)

Gain is worked out separately for each flagged category, over all its confirmed history in
date order:

- **Running totals.** The app keeps a running total of money out and money back.
- **When gain is counted.** When money back minus money out goes above the gain already
  counted, the difference is **new gain**. It counts as income in that category, on the date of
  the transaction that caused it.
- **Gain is never taken back.** Reinvesting later doesn't reverse it. A return below what was
  paid in is **never a loss**: the shortfall counts as "still invested".
- **Example:** pay 100k, get 120k back: +20k gain. Reinvest 120k: no change. Get 130k back:
  +10k more gain.

### "Count profit as income" off

This is for savings circles and money that only ever comes back, never as profit.

- **Nothing in the category is ever income or spending,** in any month.
- **Its balance is reported both ways:**
  - "still invested" when more was paid than received;
  - "still to pay" when more was received than paid, for example a gameya payout received
    before every instalment is in.
- **Turning "Don't count in totals" off** also resets this switch to on.

### The "Not counted" card on Home

- **When it appears:** only in a month that has flagged transactions.
- **What it shows:**
  - money out · money back · gain (gain only when above 0);
  - then "still invested" and "still to pay" as **two separate lines**, each shown only when
    above 0.

  The two balances are never netted against each other. Money tied up in an investment and
  money owed on a gameya are different facts.

### The "Include not-counted" switch

- **Where it shows:** under the Home total, only in a month with flagged transactions. It also
  controls Statistics.
- **Off (default):** the rules above.
- **On:** every flagged transaction counts at face value, as spending and income, with no gain
  logic.
- **Where it doesn't reach:** budgets, budget alerts and the widget always follow the "off"
  rules.
- **Storage:** this device only.
