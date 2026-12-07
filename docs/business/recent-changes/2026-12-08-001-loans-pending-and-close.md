# 2026-12-08 — Pending items into loans, and sheets that always close

**What changed:** a pending item can go straight into a loan. The loan pick lists now offer
pending items too (tagged "Pending"), and each pending item on the Pending screen has "Add to
loans": an expense starts a new loan, an income is money back on an open loan picked from a short
list (with no open loans, it says so). Linking a pending item confirms it in the same step, just
like Confirm, so its message text is cleared and it leaves Pending and the badge; cancelling leaves
it pending. Separately, every sheet now has a close (×) button, loan sheets never grow over the
backdrop, and the pick lists show 20 items at a time with "Enter it manually instead" at the top.

**Why:** the owner couldn't close the "Already in the app?" sheet, and wanted to file pending
InstaPay transfers as loans without confirming them first.

**Touched:** §6 (new "Add to loans" action), §8 "Lent money" (ways in, pick lists),
§12 (invariant 18: a loan only holds confirmed rows; a pending one joins only by being
confirmed). Database: migration 0028.
