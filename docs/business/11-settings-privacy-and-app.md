# §11 Settings, privacy and app lifecycle

## Language

- **Options:** English or Arabic. Arabic switches the whole app to right-to-left.
- **Effect:** the change shows immediately and is saved to the profile. The server uses it for
  budget alerts (§10).
- **Before signing in:** the sign-in and sign-up screens have their own language switch, stored
  on the device. The language chosen at sign-up becomes the profile's language.
- **Numbers:** always Western digits (§3).

## Privacy

- **Hide amounts.** An eye button on Home masks every amount on Home, in Statistics and in lists.
  It's stored on this device and off by default.
- **Message text.** The original message text is deleted once an item is confirmed (§4).
- **The AI.** Spoken audio and typed or SMS text are sent to an outside AI service to be
  transcribed and categorised. Each call is logged, with its outcome, timing, confidence and
  size, but **not** the text itself, to watch reliability.

## Stored on this device, not on the account **(inferred)**

- the categories hidden everywhere and the ones hidden from Home;
- Hide amounts;
- Include not-counted;
- the budget card on Home;
- quick-action presets;
- the queue of notification actions waiting to run;
- whether the SMS tutorial has been seen.

The start day is also kept on the device, but it's copied to the account.

## Forced update

- **What it does:** the operator can set a minimum iOS app version. Below it, the whole app,
  sign-in included, is replaced by an "update required" screen.
- **When it's checked:** once per launch.
- **It fails open:** if the check fails, or the app's version is unknown (a development build),
  the app is never blocked.

## Updates without a store release

JavaScript-only changes reach users as over-the-air updates. The app's binary is updated only
through a store build. That covers the widget, the Shortcuts action and any native capability.

## Settings sections, in order

1. Account (email)
2. Statistics and Budgets links
3. Accounts (§8)
4. Language
5. Categories (§7)
6. Gold (§8)
7. Start of month (§9)
8. SMS auto-capture guide and tutorial (§5)
9. SMS keyword rules (§5)
10. Notification quick actions (§6)
11. Sign out and delete account (§2)
