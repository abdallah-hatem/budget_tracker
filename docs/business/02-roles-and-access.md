# §2 Roles and access

## Roles

| Role | Who | Can |
|---|---|---|
| **User** | Anyone who has signed up and is not deleted | Read and change only their own data: transactions, accounts, custom categories, rules, budgets, gold, devices and SMS keys |
| **Visitor** | Not signed in | Only the sign-in, sign-up and email-verification screens. Can switch the language of those screens |
| **The owner, as operator** | The developer, outside the app | Sets the minimum app version, runs the daily budget check, and can recover a deleted account. No admin screen exists |

- Every user's data is isolated from every other user's. No user can see another user's
  transactions, accounts, categories, rules, budgets, alerts, gold or devices.
- Built-in categories are shared by everyone and read-only. Custom categories are visible only
  to the user who created them (§7).
- The gold price and the minimum app version are shared by everyone. Users can read them but
  never change them.

## Signing in

- **Ways to sign in:** email and password, or Sign in with Apple (iOS only). Google sign-in is not
  in this build. There is no "forgot password" flow.
- **Sign-up:**
  1. The user signs up with email, password and the language picked on the sign-up screen.
  2. The email must be verified before the first sign-in. A "Resend" link has a 60-second
     cooldown, both after sign-up and on a sign-in blocked by an unverified email.
- **Every new user starts with:**
  - a profile in the chosen language (English by default);
  - one account called "Main" with a zero balance, set as the default (§8).
- **Staying signed in:** a network error during start-up never signs the user out. The app
  waits and retries instead.
- **Signing out:** asks for confirmation first. It also blanks the widget.

## Deleting an account

- **What it does:** after a confirmation, the account is marked deleted and the user is signed
  out. Nothing is erased, so the owner can recover the account.
- **What the user sees:** the confirmation says they won't be able to sign back in. From then
  on, any session for that account is dropped as soon as it opens.
- **Limit:** this block is enforced by the app, not by the server **(inferred)** — see the
  adopt spec's Questions.

## SMS keys

The SMS intake service (§5) doesn't use the user's session. A device proves who it belongs to
with a long random **SMS key**:

- The server stores only a fingerprint of the key, never the key itself.
- A user has at most one active key. Making a new one revokes every older one.
- The app makes a key silently on first sign-in on a device and keeps it in the device's secure
  storage. The iOS "Log SMS to Masareef" action reads it from there.
- There is no screen to see, copy or revoke the key in this build.
