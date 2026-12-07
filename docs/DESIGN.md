# Masareef: design ("Midnight Emerald")

This file records **the look the app has today**. It was written on 2026-12-07 when the app was
adopted, and it describes the current look without proposing changes. It gives the direction
only. The values live in code: `tailwind.config.js`, the `src/ui/` kit, and the widget's Swift
file. The original design brief is `docs/superpowers/design/midnight-emerald.md`. Where today's
code differs from that brief, this file follows the code. The places where screens skip the
tokens are listed in `docs/specs/2026-12-07-adopt.md`.

## Personality

> **A dark, quiet, premium ledger that lights up only where your money does.**

Grey on near-black everywhere. **One emerald accent** marks the things that matter: the big
number, the active tab, the main action, a selected chip, and money coming in. The brief puts it
as "restraint = premium".

## Platform and chrome

- **Dark only.** There is no light theme. The status bar, splash and Android adaptive icon all
  use the canvas colour.
- **Bottom navigation is a custom floating tab bar,** not the native tab bar. It's a detached
  pill on the raised surface, inset from the screen edges, with a soft shadow. It holds Home,
  Pending (with a count badge), Transactions and Settings, with a large raised emerald **capture
  button** in the centre:
  - tap it for voice;
  - hold it for the type/manual menu.
- **The active tab** lifts and grows slightly on a spring, and turns emerald. Inactive tabs use
  the tertiary ink colour.
- **Tab screens have no header bar.** Each screen starts with its own content: on Home, the
  month pill and the hide-amounts eye.
- **Pushed screens:** Statistics and Budgets are pushed as cards over the tabs.
- **Sheets** for edit, manual entry, type, the month picker, the Added card and the recording
  overlay are custom modals on the "overlay" surface, with large top corners.
- **Right-to-left:** in Arabic the whole layout mirrors. Rows reverse, text aligns to the right
  and chevrons flip.

## Colour roles

| Role | Used for |
|---|---|
| **canvas** | The app background, the splash, and the widget background |
| **surface** | Cards. Depth comes from lighter surfaces, not shadows |
| **overlay** | Sheets, modals, the floating tab bar, and progress-bar tracks |
| **border** | Hairlines, used sparingly. A step in surface lightness is preferred |
| **ink / ink2 / ink3** | Primary text, secondary text, and tertiary text/labels/inactive icons |
| **accent (emerald)** | The single brand colour: the hero number, the active tab, the main button, a selected pill, the capture button, and income |
| **accentPress** | The accent while pressed |
| **accentSoft** | A see-through emerald tint behind selected chips and soft icons |
| **income** | Same as accent. Income shows with a leading "+" |
| **expense** | The same as ink, on purpose. **Normal spending is never red** |
| **danger** | Only for over budget, destructive actions and errors |
| **warning** | Approaching a budget's warning level |

**Category colours** are a separate fixed palette, one hue per category. They are used **only**
to tint the category's icon tile and its donut slice, and never to show whether money went in or
out.

## Type

| Font | Used for |
|---|---|
| **Sora** (bold / semibold) | Every number: balances, the hero amount, row amounts, chart centres. Tabular, lining figures and Western digits in both languages |
| **Plus Jakarta Sans** | English interface text |
| **Readex Pro** | Arabic interface text. The text component picks Jakarta or Readex from the app language |

The hierarchy is strong:

- A very large **hero amount**. The currency symbol and the decimals are set smaller, in the
  secondary ink.
- A screen title, a section title, and a card title.
- Body text.
- Small, **uppercase, letter-spaced section labels** in the tertiary ink.
- Row amounts sit at the end of the row.

## Iconography

- **Interface icons:** stock Ionicons, for tabs and controls.
- **Category icons:** stock Material Community icons, drawn in the category colour on a tile of
  that colour at about 14% opacity.

The original brief's emoji category icons are no longer used.

## Component kit (`src/ui/`)

The kit is the house's own (not React Native Reusables). Each part is styled once:

| Component | What it is |
|---|---|
| `Screen` | The screen wrapper |
| `Card`, `CollapsibleCard` | Content cards; the collapsible one folds open and shut |
| `AppText` | Text in the right font for the language, defaulting to ink |
| `Money` | An amount, using Sora and respecting hide-amounts |
| `Hero` | The big amount block |
| `CategoryAvatar` | The category's icon tile |
| `SectionLabel` | The small uppercase section label |
| `Pill` | A pill that can be selected |
| `ViewToggle` | The expenses/income toggle |
| `PrimaryButton` | A full-width emerald button with dark text |
| `PressableScale` | The shared press feedback |
| `NumericInput` | Amount entry |
| `DateTimeField` | Date and time entry |
| `MonthPicker` | The month chooser |
| `EmptyState` | A soft accent icon in a circle, a headline, a line of text and an optional action |
| `Skeleton`, `RowSkeleton`, `ListSkeleton` | Loading placeholders |
| `SpendingDonut` | The spending donut: gaps between slices, the total in the centre, at most about 6 slices with the rest grouped as "Other" |
| `TransactionRow` | A transaction line in a list |
| `MaskDots` | The dots shown in place of a hidden amount |
| `FloatingTabBar` | The bottom navigation |
| `LanguageToggle` | The language switch |
| `MicHoldHint` | The hint for holding the capture button |

## Motion and haptics

- **Press feedback:** every tappable control scales down slightly on a spring as it's pressed,
  through `PressableScale`.
- **Entrances:** Home's sections fade and rise in one after another, a short delay apart. This
  is a timing animation, not a spring.
- **Tab bar:** the active tab moves on a spring.
- **Loading:** skeletons shaped like the content appear while the first load runs.
- **Haptics:**
  - a *selection* tick on tab presses, toggles and pills;
  - a *light or medium impact* on the capture button and the main actions;
  - a *success* notification when a capture saves.

## Signature moments

1. **The hero amount on Home.** A huge emerald-and-ink number in Sora, with the month pill above
   it.
2. **The capture button and the recording overlay.** Hold or tap the raised emerald button, then
   speak.
3. **The "Added" card.** What you said appears as rows right away, with Undo.

## Don'ts (from the brief, still followed)

- Don't use red for ordinary spending, or rainbow colours to show direction.
- Don't use pure black or pure white.
- Don't put drop shadows or hard borders on cards. Shadows are only for the floating tab bar,
  the capture button and the emerald glow on the main action.
- Don't show more than about 6 slices in the donut.
- Don't use a second accent colour.
- Don't use the operating system's default fonts.
