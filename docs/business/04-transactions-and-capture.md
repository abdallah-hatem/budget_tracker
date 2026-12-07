# §4 Transactions and capture

## The transaction

A transaction belongs to one user. It has:

- a **type**: expense or income;
- an **amount**: greater than 0, in EGP;
- one **category**, which must exist (§7);
- an optional **note**;
- an **account**: when none is given, the user's default account is used (§8);
- a **date and time**;
- a **source**: voice, text (typed or manual), or SMS;
- a **status**: pending or confirmed;
- the AI's **confidence**, from 0 to 1.

Statuses work like this:

- **Pending** means it came from a bank message and waits for review (§6). Pending items never
  count anywhere: not in totals, balances, budgets, statistics or the widget.
- **Confirmed** means it's real. Only confirmed items count.
- The original message or spoken words are kept while an item is pending. They are wiped the
  moment it is confirmed.

## Ways to capture

Capture can be started from:

- the centre tab button: tap for voice, or hold for a menu with type and manual;
- the app-icon quick actions: voice, type, manual, and a shortcut to the transactions list;
- the iOS widget's buttons;
- a capture link with a mode of voice, type or manual. A missing or unknown mode means voice.

### Voice

1. The user taps the button and speaks. Recording continues until they tap Stop; Cancel throws
   the recording away.
2. The audio is transcribed on the server in the user's language, and that text is
   categorised by the AI.
3. If no audio was produced, the phone's own transcript is categorised instead.
4. If no speech is found, the user is told and nothing is saved.

### Typed

The user types a sentence ("coffee 45 and uber 120"), and the AI categorises it.

### What the AI does with a sentence

These rules apply to both voice and typed capture:

- **One sentence can give several transactions.**
- **Each one is saved as confirmed straight away. There is no review step for spoken or typed
  capture.**
- Items with no usable amount are dropped. If none are left, the user sees "couldn't find an
  amount", and nothing is saved.
- **The date** is the one the sentence states, otherwise now. **(inferred)** The AI isn't told
  today's date, so relative dates like "yesterday" aren't reliable.
- **The account** is always the user's default.
- **The category** can be any built-in or custom category. The AI is told to use "Other
  expense" or "Other income" only as a last resort.

### After saving

An **"Added" card** lists the new items:

- Tap a row to edit or delete it.
- **Undo** deletes the whole batch.
- Close keeps everything.
- The card has no time limit.
- A single item with confidence below 0.6 is flagged "Check this".

### Manual entry (no AI)

1. The user picks a type (expense by default) and enters an amount greater than 0.
2. They choose a category. Switching the type resets the category to one of that type.
3. They can add a note, and a date and time (default now, no limits).
4. The item is saved as confirmed, with full confidence, to the default account.

### When capture fails

The user sees a short message that disappears after about 4.5 seconds.

## Editing and deleting

- Any transaction can be edited from Transactions, from the Added card, or from Pending (§6).
- The fields that can change are type, amount (must stay above 0), category, note, account and
  date and time.
- **Delete removes the transaction permanently.**

## The transactions list

- The list shows one **financial month** (§9) of **confirmed** items, newest first, grouped by
  day. Each day shows its net total (income − expenses).
- **Filters:**
  - expenses or income, with expenses as the default; switching clears the category filter;
  - one category, chosen from the visible categories (§7).
- **Hidden from the list:** both sides of a paired internal transfer (§5).
- **From the home screen:** tapping a category there opens this list filtered to that category
  and type.
