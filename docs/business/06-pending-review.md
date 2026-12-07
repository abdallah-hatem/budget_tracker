# §6 Pending review

Every SMS item starts as **pending** (§5). Pending items don't count anywhere until confirmed.

## The Pending screen

- **What it shows:** all pending items, newest first. Each shows the note (or the category), the
  amount, a "via SMS" label and the first two lines of the original message.
- **When it refreshes:** on opening the tab, on returning to the app, and after any change.
- **Actions on each item:**
  - **Confirm:** the item becomes confirmed.
  - **Edit:** change any field.
    - **Save** keeps it pending.
    - **Confirm** saves and confirms it.
  - **Reject:** the item is **deleted permanently**.
  - **Add to loans** (§8 "Lent money"), shown on items a loan pick list could offer (last 60
    days, not a paired transfer, not a "Don't count in totals" category):
    - an **expense** opens Lend money with the item already picked, for a new loan;
    - an **income** first asks which open loan it is money back for (friend's name and what is
      left), then opens Got money back with the item already picked. Loans it can't fit are shown
      greyed out with the reason ("More than owed", "Dated before the loan"); with no open loans,
      or none it fits, it says so.
    - **Saving confirms the item** in the same step, exactly as Confirm does: it becomes
      confirmed, its original message text is cleared (§12 rule 13), and it leaves this list and
      the badge. **Closing** at any step leaves it pending and untouched.
- **Confirm all:** asks "Confirm all n?". It confirms only the items the user was looking at,
  and only those still pending.
- **App-icon badge:** always the number of pending items.

## Acting from the notification

Long-pressing the "New transaction to review" notification offers:

| Action | Effect | Opens the app? |
|---|---|---|
| Confirm | Confirms the item as it is | No |
| One button per **quick-action preset** | Files the item under the preset's category, type and note, and confirms it | No |
| Add note | Asks for a note, then confirms with it (an empty note just confirms) | No |
| Edit | Opens Pending with that item's edit sheet | Yes |
| Reject | Deletes the item | No |

- **Lost actions are retried.** An action tapped from the notification is saved on the device
  before it runs. If it fails (no network, app killed), it's retried at the next launch and on
  every return to the app.
- **Late actions only touch pending items.** Reject and quick actions apply only while the item
  is still pending. If it was confirmed, edited or linked to a loan in the meantime, the action
  does nothing and is dropped from the queue (it is not retried).
- **Queue limits:** at most 50 actions can wait. A repeated action on the same item replaces the
  earlier one.
- **Badge:** it drops by one as soon as the action is tapped.

## Quick-action presets

- **What a preset is:** a category plus an optional note, so a common merchant can be filed from
  the notification in one tap.
- **How many:** at most **3**.
- **Type:** follows the category's kind at the time the preset was made.
- **Managing them:** set up in Settings. They can be added or deleted, not edited.
- **Where they live:** on this device only, not on the account. **(inferred)**
