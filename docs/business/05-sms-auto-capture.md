# §5 SMS auto-capture

Bank and wallet text messages become **pending** transactions with no typing.

## How a message arrives

- **iOS:** the app installs a "Log SMS to Masareef" action for the Shortcuts app.
  1. The user creates a personal automation: "Message contains …" → run that action with the
     message.
  2. The action sends the message text and the device's SMS key (§2) to the SMS intake service.
     It runs silently and never opens the app.
  3. Settings has a three-step guide, and there's an animated tutorial. The tutorial shows once
     after a new account's first sign-in (accounts under 24 hours old) and can be replayed from
     Settings.
- **Android:** the intake also accepts notification text that repeats itself; the repeat is
  collapsed so the amount isn't counted twice. The Android app is on a separate branch (§13).

## What the intake decides, in order

1. **No key, or a revoked key** → refused.
2. **Empty message, or longer than 2,000 characters** → refused.
3. **No digit anywhere** (Western or Arabic-Indic) → skipped without asking the AI. It can't
   hold an amount.
4. **The date** is the time the message was received, if the device sent one. Otherwise it's
   the time the intake got it. A date more than 5 minutes in the future is replaced by now.
5. **Duplicate check.** The same message can arrive twice: an automation can fire twice, and
   Android can re-post a notification. So:
   - A message with a **reference number or a time of day** is the same message forever. A
     repeat is ignored.
   - A message with **neither** is treated as a repeat only when it arrives within the same
     10-minute window. Two real, identical transfers on the same day must both survive.
   - This deliberately leans towards "a duplicate slipped through" rather than "a real payment
     was lost". **(inferred)**
6. **The AI reads the message:**
   - whether money left or came in;
   - the amount of this transaction, never the balance;
   - the category;
   - a short note;
   - whether the message is really a **transaction**, an **offer** (cashback, discount, points)
     or **other** (OTP, balance, info, or an unpaid bill or fine demanding payment).

   Only real transactions with an amount above 0 go on. When unsure, the AI is told to prefer
   "transaction".
7. **SMS keyword rules** (below) can override the category, the note and the type.
8. **Saved as pending** in the default account, with source SMS.
9. **InstaPay pairing** (below).
10. **Notification:** "New transaction to review", showing the amount and the note or category,
    with long-press actions (§6). The app-icon badge is set to the number of pending items.
    Failed deliveries are logged, and devices the push service reports as gone are forgotten.

A notification failure never affects whether the transaction is saved.

## SMS keyword rules

- **What a rule is:** a keyword, a category and an optional note.
- **Matching:** a rule matches when the keyword appears anywhere in the message, ignoring case.
  If several match, **the longest keyword wins**.
- **A matching rule sets:**
  - the category;
  - the note, if the rule has one;
  - the type, decided by the category: built-in income categories give income, anything else
    gives expense (see the Questions in the adopt spec).
- **Managing rules:** rules can be added or deleted, not edited. They're listed newest first.
- **If the rules can't be read,** the AI's reading is used.

## InstaPay internal transfers

Paying a card from a bank account through InstaPay produces two messages: a debit from one
account and a credit to the other. That's money moved between the user's own accounts, not
spending.

- **The note.** Any InstaPay or instant-payment message gets the note "instapay". An incoming one
  defaults to "Transfer in"; an outgoing one defaults to "Other expense".
- **The reference.** For InstaPay messages, the bank's reference number is kept.
- **Pairing.** Right after saving, the intake looks for the opposite side: an SMS item of the
  opposite type, the same amount, not already paired, within **40 seconds**.
  - A matching reference always wins.
  - If no reference matches, a **single** candidate in the window is accepted. Some banks give
    each side a different reference.
  - If there are several candidates, nothing is paired and both stay for review.
- **A paired item:**
  - both sides become confirmed and marked as an internal transfer;
  - neither side counts in totals, statistics, budgets, the widget or account balances;
  - neither appears in the transactions list;
  - no notification is sent.
- **Late arrivals.** The intake waits about 45 seconds before notifying about an InstaPay item.
  If the other side turns up in that time, they are paired silently.
- **If pairing fails,** the item stays pending. A real payment is never lost.
