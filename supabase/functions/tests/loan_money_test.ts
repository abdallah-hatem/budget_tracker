import { assertEquals } from "@std/assert";
import { isLoanMoney, withoutLoanMoney } from "../_shared/loanMoney.ts";

// §12 "Loan money is never spending or income": the daily budget check reads
// rows through withoutLoanMoney, so lent / paid-back / offset rows never reach
// a budget, an alert or an insight. Forgiveness is ordinary spending.
Deno.test("withoutLoanMoney drops lend, repay and the forgive offset; keeps forgive and plain rows", () => {
  const rows = [
    { id: "plain", amount: 100, loan_id: null, loan_role: null },
    { id: "lend", amount: 500, loan_id: "L", loan_role: "lend" },
    { id: "repay", amount: 200, loan_id: "L", loan_role: "repay" },
    { id: "offset", amount: 300, loan_id: "L", loan_role: "forgive_offset" },
    { id: "forgive", amount: 300, loan_id: "L", loan_role: "forgive" },
  ];
  assertEquals(withoutLoanMoney(rows).map((r) => r.id), ["plain", "forgive"]);
});

Deno.test("rows without loan columns (pre-0027 shape) all count", () => {
  const old: { id: string; loan_id?: string | null }[] = [{ id: "a" }, { id: "b" }];
  assertEquals(withoutLoanMoney(old).length, 2);
  assertEquals(isLoanMoney({}), false);
});
