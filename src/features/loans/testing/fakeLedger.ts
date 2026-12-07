/**
 * TEST-ONLY in-memory stand-in for the Supabase client, used by the lent-money
 * whole-flow and scenario tests so they exercise the REAL src/features/loans/
 * api.ts and the REAL total functions end to end.
 *
 * It mirrors, in JS, what the database does for these tables:
 *   - RLS: every read/write is limited to the "signed-in" user's rows;
 *   - the default-account trigger (0004): an insert without account_id lands in
 *     the user's default account;
 *   - the loan guard trigger and delete_loan() from migration 0027 (keep in step
 *     with supabase/migrations/0027_loans.sql);
 *   - the account_balances view formula (0024): opening + confirmed income −
 *     confirmed expenses, paired transfers left out.
 *
 * Only the query-builder calls the app uses are implemented.
 */
import type { Account, Category, Loan, Transaction } from '../../../types';

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

export interface FakeLedger {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: { from: (table: string) => any; rpc: (fn: string, args: Row) => Promise<{ data: null; error: { message: string } | null }> };
  tables: { transactions: Transaction[]; loans: Loan[]; accounts: Account[]; categories: Category[] };
  setUser: (id: string) => void;
  user: () => string;
  /** account_balances view, for the signed-in user. */
  balances: () => Record<string, number>;
  /** Sum of the signed-in user's balances (net worth without gold). */
  netWorth: () => number;
  /** The signed-in user's rows (what the app may read). */
  myTransactions: () => Transaction[];
}

let idSeq = 0;
const nextId = (p: string) => `${p}-${++idSeq}`;
const cents = (n: unknown) => Math.round(Number(n) * 100);

class GuardError extends Error {}

export function createFakeLedger(seed: {
  user?: string;
  accounts?: Account[];
  categories?: Category[];
} = {}): FakeLedger {
  let currentUser = seed.user ?? 'u1';
  const tables = {
    transactions: [] as Transaction[],
    loans: [] as Loan[],
    accounts: [...(seed.accounts ?? [])],
    categories: [...(seed.categories ?? [])],
  };

  // ── 0027 loan guard, mirrored ────────────────────────────────────────────
  function guard(next: Transaction, prev: Transaction | null): void {
    if (next.loan_id == null) return;
    if (prev && prev.loan_id != null && prev.loan_id !== next.loan_id) throw new GuardError('loan_already_linked');
    if (next.status !== 'confirmed') throw new GuardError('loan_pending');
    if (next.is_internal_transfer) throw new GuardError('loan_internal_transfer');
    const role = next.loan_role;
    if (((role === 'lend' || role === 'forgive') && next.type !== 'expense') ||
        ((role === 'repay' || role === 'forgive_offset') && next.type !== 'income')) {
      throw new GuardError('loan_wrong_type');
    }
    const loan = tables.loans.find((l) => l.id === next.loan_id && l.user_id === next.user_id);
    if (!loan) throw new GuardError('foreign key violation transactions_loan_fk');
    const others = tables.transactions.filter(
      (t) => t.loan_id === next.loan_id && t.status === 'confirmed' && t.id !== next.id,
    );
    let lent = 0;
    let back = 0;
    let forgiven = 0;
    let lends = 0;
    let forgives = 0;
    for (const t of others) {
      if (t.loan_role === 'lend') { lent += cents(t.amount); lends++; }
      if (t.loan_role === 'repay') back += cents(t.amount);
      if (t.loan_role === 'forgive') { forgiven += cents(t.amount); forgives++; }
    }
    if (role === 'lend') {
      if (lends > 0) throw new GuardError('loan_second_lend');
      lent += cents(next.amount);
    } else if (role === 'repay') back += cents(next.amount);
    else if (role === 'forgive') {
      if (forgives > 0) throw new GuardError('loan_already_forgiven');
      forgiven += cents(next.amount);
    }
    if ((role === 'repay' || role === 'forgive') && lent === 0) throw new GuardError('loan_overpaid');
    if (lent - back - forgiven < 0) throw new GuardError('loan_overpaid');
  }

  function defaultAccount(user: string): string | null {
    return tables.accounts.find((a) => a.user_id === user && a.is_default)?.id ?? null;
  }

  function tableRows(name: string): Row[] {
    const t = (tables as unknown as Record<string, Row[]>)[name];
    if (!t) throw new Error(`fake: no table ${name}`);
    return t;
  }

  function normaliseInsert(table: string, raw: Row): Row {
    const now = new Date().toISOString();
    if (table === 'loans') {
      const name = String(raw.name ?? '');
      if (name !== name.trim() || name.length < 1 || name.length > 40) throw new GuardError('loans_name_check');
      return { id: nextId('loan'), user_id: currentUser, due_date: null, note: null, created_at: now, ...raw };
    }
    if (table === 'transactions') {
      const r: Row = {
        id: nextId('tx'),
        user_id: currentUser,
        currency: 'EGP',
        status: 'confirmed',
        is_internal_transfer: false,
        loan_id: null,
        loan_role: null,
        loan_linked: false,
        loan_original_category: null,
        transfer_reference: null,
        created_at: now,
        occurred_at: now,
        note: null,
        raw_text: null,
        confidence: null,
        ...raw,
      };
      if (r.account_id == null) r.account_id = defaultAccount(currentUser);
      if (!(Number(r.amount) > 0)) throw new GuardError('amount check');
      if ((r.loan_id == null) !== (r.loan_role == null)) throw new GuardError('transactions_loan_pair_ck');
      return r;
    }
    return { id: nextId(table), user_id: currentUser, created_at: now, ...raw };
  }

  class BuilderImpl {
    private filters: Filter[] = [];
    private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    private payload: Row | Row[] | null = null;
    private sorts: { col: string; asc: boolean }[] = [];
    private rangeFrom = 0;
    private rangeTo = Infinity;
    private limitN = Infinity;
    private mode: 'many' | 'single' | 'maybe' = 'many';
    private returning = false;
    constructor(private table: string) {}

    select(_cols?: string) {
      if (this.op === 'select') this.op = 'select';
      else this.returning = true;
      return this;
    }
    insert(rows: Row | Row[]) { this.op = 'insert'; this.payload = rows; return this; }
    update(patch: Row) { this.op = 'update'; this.payload = patch; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(col: string, v: unknown) { this.filters.push((r) => r[col] === v); return this; }
    is(col: string, v: unknown) { this.filters.push((r) => (v === null ? r[col] == null : r[col] === v)); return this; }
    not(col: string, op: string, v: unknown) {
      if (op === 'is' && v === null) this.filters.push((r) => r[col] != null);
      else throw new Error('fake: unsupported not()');
      return this;
    }
    in(col: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[col])); return this; }
    gte(col: string, v: string) { this.filters.push((r) => Date.parse(String(r[col])) >= Date.parse(v)); return this; }
    lt(col: string, v: string) { this.filters.push((r) => Date.parse(String(r[col])) < Date.parse(v)); return this; }
    order(col: string, o?: { ascending?: boolean }) { this.sorts.push({ col, asc: o?.ascending !== false }); return this; }
    range(a: number, b: number) { this.rangeFrom = a; this.rangeTo = b; return this; }
    limit(n: number) { this.limitN = n; return this; }
    single() { this.mode = 'single'; return this; }
    maybeSingle() { this.mode = 'maybe'; return this; }

    private visible(): Row[] {
      // RLS: own rows only (categories: built-ins + own).
      return tableRows(this.table).filter((r) =>
        this.table === 'categories' ? r.user_id == null || r.user_id === currentUser : r.user_id === currentUser,
      );
    }

    private run(): { data: unknown; error: { message: string } | null } {
      try {
        const rows = this.execute();
        if (this.mode === 'single') {
          if (rows.length !== 1) return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned' } };
          return { data: rows[0], error: null };
        }
        if (this.mode === 'maybe') return { data: rows[0] ?? null, error: null };
        return { data: rows, error: null };
      } catch (e) {
        return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
      }
    }

    private execute(): Row[] {
      const all = tableRows(this.table);
      if (this.op === 'insert') {
        const list = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[];
        const made: Row[] = [];
        // One statement: all rows or none.
        const snapshot = [...all];
        try {
          for (const raw of list) {
            const r = normaliseInsert(this.table, raw);
            if (this.table === 'transactions') guard(r as unknown as Transaction, null);
            all.push(r);
            made.push(r);
          }
        } catch (e) {
          all.length = 0;
          all.push(...snapshot);
          throw e;
        }
        return made.map((r) => ({ ...r }));
      }
      const matched = this.visible().filter((r) => this.filters.every((f) => f(r)));
      if (this.op === 'update') {
        const patch = this.payload as Row;
        const before = matched.map((r) => ({ ...r }));
        try {
          for (const r of matched) {
            const prev = { ...r } as unknown as Transaction;
            Object.assign(r, patch);
            if ((r.loan_id == null) !== (r.loan_role == null) && this.table === 'transactions') {
              throw new GuardError('transactions_loan_pair_ck');
            }
            if (this.table === 'transactions') guard(r as unknown as Transaction, prev);
          }
        } catch (e) {
          matched.forEach((r, i) => {
            for (const k of Object.keys(r)) delete r[k];
            Object.assign(r, before[i]);
          });
          throw e;
        }
        return matched.map((r) => ({ ...r }));
      }
      if (this.op === 'delete') {
        if (this.table === 'loans') {
          for (const l of matched) {
            if (tables.transactions.some((t) => t.loan_id === l.id)) {
              throw new GuardError('foreign key violation transactions_loan_fk');
            }
          }
        }
        for (const r of matched) all.splice(all.indexOf(r), 1);
        return matched;
      }
      let out = [...matched];
      for (const s of [...this.sorts].reverse()) {
        out.sort((a, b) => {
          const av = String(a[s.col] ?? '');
          const bv = String(b[s.col] ?? '');
          return (av < bv ? -1 : av > bv ? 1 : 0) * (s.asc ? 1 : -1);
        });
      }
      out = out.slice(this.rangeFrom, this.rangeTo === Infinity ? undefined : this.rangeTo + 1);
      if (this.limitN !== Infinity) out = out.slice(0, this.limitN);
      return out.map((r) => ({ ...r }));
    }

    then<T>(resolve: (v: { data: unknown; error: { message: string } | null }) => T, reject?: (e: unknown) => T) {
      return Promise.resolve().then(() => this.run()).then(resolve, reject);
    }
  }

  async function rpc(fn: string, args: Row) {
    if (fn !== 'delete_loan') return { data: null, error: { message: `fake: no rpc ${fn}` } };
    const id = args.p_loan_id;
    const mine = tables.transactions.filter((t) => t.loan_id === id && t.user_id === currentUser);
    for (const t of mine) {
      if (t.loan_linked) {
        const original = tables.categories.find((c) => c.slug === t.loan_original_category && (c.user_id == null || c.user_id === currentUser));
        t.category_slug = original ? original.slug : t.type === 'income' ? 'other_income' : 'other_expense';
        t.loan_id = null;
        t.loan_role = null;
        t.loan_linked = false;
        t.loan_original_category = null;
      }
    }
    tables.transactions = tables.transactions.filter((t) => !(t.loan_id === id && t.user_id === currentUser));
    tables.loans = tables.loans.filter((l) => !(l.id === id && l.user_id === currentUser));
    return { data: null, error: null };
  }

  function balances(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const a of tables.accounts.filter((x) => x.user_id === currentUser)) {
      let c = cents(a.opening_balance);
      for (const t of tables.transactions) {
        if (t.account_id !== a.id || t.status !== 'confirmed' || t.is_internal_transfer) continue;
        c += t.type === 'income' ? cents(t.amount) : -cents(t.amount);
      }
      out[a.name] = c / 100;
    }
    return out;
  }

  return {
    client: { from: (table: string) => new BuilderImpl(table), rpc },
    get tables() {
      return tables;
    },
    setUser: (id: string) => {
      currentUser = id;
    },
    user: () => currentUser,
    balances,
    netWorth: () => Object.values(balances()).reduce((s, v) => s + cents(v), 0) / 100,
    myTransactions: () => tables.transactions.filter((t) => t.user_id === currentUser).map((t) => ({ ...t })),
  };
}
