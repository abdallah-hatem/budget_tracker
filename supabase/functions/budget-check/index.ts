// Edge Function: budget-check
// Invoked once daily by pg_cron + pg_net. For every user with budgets (or
// enough history for insights) it aggregates this cycle's CONFIRMED expense
// spend, evaluates thresholds / pace / insights, drops anything already sent
// this cycle, and delivers AT MOST ONE push per user.
//
// Every DB/network touch is behind `deps` so the tests run with no network.
//
// NOTE: this file contains ONLY the pure handler (`handleBudgetCheck`) and its
// types. The production `Deno.serve` wiring, Supabase client construction, and
// real dependency implementations are Task 7's job, not this one.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { withoutLoanMoney } from "../_shared/loanMoney.ts";
import { cycleFor, type Cycle } from "../_shared/budgetCycles.ts";
import {
  detectInsights,
  evaluateBudget,
  type AlertDescriptor,
  type BudgetRow,
  type CategoryHistory,
} from "../_shared/budgetEval.ts";

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface ActiveUser {
  userId: string;
  monthStartDay: number;
  locale: string;
}

export interface SentAlert {
  budget_id: string | null;
  kind: string;
  cycle_key: string;
  category_slug: string | null;
}

export interface AlertRow {
  user_id: string;
  budget_id: string | null;
  kind: string;
  cycle_key: string;
  category_slug: string | null;
  meta: Record<string, unknown>;
}

export interface BudgetCheckDeps {
  /**
   * The service-role key this invocation must present as its bearer token.
   * This is a service-role-only endpoint (see the auth check in
   * `handleBudgetCheck`) — the scheduled pg_cron job (see
   * supabase/migrations/0018_budget_check_cron.sql) sends the real
   * service-role key from Vault as its Authorization header.
   */
  serviceRoleKey: string;
  now: () => Date;
  listActiveUsers: () => Promise<ActiveUser[]>;
  listBudgets: (userId: string) => Promise<BudgetRow[]>;
  getCycleSpend: (
    userId: string,
    start: Date,
    end: Date,
  ) => Promise<{ overall: number; byCategory: Record<string, number> }>;
  getCategoryHistory: (userId: string, cycle: Cycle) => Promise<CategoryHistory[]>;
  listSentAlerts: (userId: string, cycleKeys: string[]) => Promise<SentAlert[]>;
  recordAlerts: (userId: string, rows: AlertRow[]) => Promise<void>;
  getPushTokens: (userId: string) => Promise<string[]>;
  sendPush: (messages: ExpoPushMessage[]) => Promise<void>;
  /**
   * slug -> localized display label (name_en/name_ar) for every category
   * visible to this user: the global built-ins (categories.user_id is null)
   * PLUS this user's own custom categories. Missing/unknown slugs are handled
   * by the caller (falls back to the raw slug), not by this dep.
   */
  getCategoryLabels: (userId: string, locale: string) => Promise<Record<string, string>>;
  /**
   * Slugs of this user's categories flagged "Don't count in totals"
   * (categories.exclude_from_totals). Their spend is money moved, not spent,
   * so it never counts toward a budget or an insight.
   */
  getExcludedCategorySlugs: (userId: string) => Promise<string[]>;
}

type CycleSpend = { overall: number; byCategory: Record<string, number> };

/**
 * Drop "Don't count in totals" categories from a cycle's spend: removed from
 * byCategory and subtracted from overall (in integer cents). Pure.
 */
export function withoutExcluded(spend: CycleSpend, excluded: ReadonlySet<string>): CycleSpend {
  if (excluded.size === 0) return spend;
  let overallC = Math.round(spend.overall * 100);
  const byCategory: Record<string, number> = {};
  for (const [slug, amt] of Object.entries(spend.byCategory)) {
    if (excluded.has(slug)) overallC -= Math.round(amt * 100);
    else byCategory[slug] = amt;
  }
  return { overall: Math.max(0, overallC) / 100, byCategory };
}

// --- Bilingual copy table -----------------------------------------------
// Edge Functions can't import src/lib/i18n.ts (React Native client code), so
// the small set of strings this job produces is duplicated here.
const COPY = {
  budgetCheck: { en: "Budget check", ar: "متابعة الميزانية" },
  weeklyRecap: { en: "Weekly recap", ar: "ملخص الأسبوع" },
  overall: { en: "Overall", ar: "الإجمالي" },
  overBy: { en: "over by", ar: "تجاوز بمقدار" },
  at100: { en: "at 100%", ar: "وصلت ١٠٠٪" },
  onPacePlus: { en: "on pace +", ar: "متوقع تجاوز +" },
  up: { en: "up", ar: "أعلى بـ" },
  // Glued directly after the count (no separating space) to match the
  // original English "6x this week" phrasing; the Arabic form needs its own
  // leading space since "مرة" is a separate word, not a suffix on the digit.
  xThisWeek: { en: "x this week", ar: " مرة هذا الأسبوع" },
  more: { en: "more", ar: "أخرى" },
} satisfies Record<string, { en: string; ar: string }>;

/** Selects the localized string for `key`, defaulting to `en` for any unknown locale. */
function t(key: keyof typeof COPY, locale: string): string {
  const entry = COPY[key];
  return locale === "ar" ? entry.ar : entry.en;
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Identity of an alert for dedup purposes — mirrors the DB unique index. */
function dedupKey(a: { budget_id?: string | null; budgetId?: string | null; kind: string; cycle_key?: string; cycleKey?: string; category_slug?: string | null; categorySlug?: string | null }): string {
  const budget = a.budget_id ?? a.budgetId ?? "";
  const cycle = a.cycle_key ?? a.cycleKey ?? "";
  const cat = a.category_slug ?? a.categorySlug ?? "";
  return `${budget}|${a.kind}|${cycle}|${cat}`;
}

/** Short human line per alert; the push body joins these with " · ". */
export function alertLine(a: AlertDescriptor, label: string, locale: string): string {
  const m = a.meta as Record<string, number>;
  switch (a.kind) {
    case "exceeded": return `${label} ${t("overBy", locale)} E£${m.over}`;
    case "reached": return `${label} ${t("at100", locale)}`;
    case "approaching": return `${label} ${m.pct}%`;
    case "pace": return `${label} ${t("onPacePlus", locale)}E£${m.over}`;
    case "insight_spike": return `${label} ${t("up", locale)} ${m.pctAbove}%`;
    case "insight_frequency": return `${label} ${m.count}${t("xThisWeek", locale)}`;
    default: return label;
  }
}

export async function handleBudgetCheck(
  req: Request,
  deps: BudgetCheckDeps,
): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed. Use POST." }, 405);
  }

  // Service-role-only endpoint: this scans EVERY user's full transaction
  // history, so the app's public anon key (a valid JWT — verify_jwt alone
  // does not exclude it) must not be sufficient to invoke it. Only the
  // scheduled pg_cron job (supabase/migrations/0018_budget_check_cron.sql),
  // which sends the service-role key from Vault as its bearer, may proceed.
  // Never log the token, matched or not.
  const authHeader = req.headers.get("Authorization") ?? "";
  const expected = deps.serviceRoleKey ? `Bearer ${deps.serviceRoleKey}` : "";
  if (!expected || authHeader !== expected) {
    return json({ error: "Unauthorized." }, 401);
  }

  const now = deps.now();
  const users = await deps.listActiveUsers();
  let notified = 0;

  for (const user of users) {
    // One user's failure must never abort the whole run.
    try {
      const budgets = await deps.listBudgets(user.userId);
      const labels = await deps.getCategoryLabels(user.userId, user.locale);
      const categoryLabel = (slug: string | null) =>
        slug === null ? t("overall", user.locale) : (labels[slug] ?? slug);
      const monthly = cycleFor("monthly", now, user.monthStartDay);
      const weekly = cycleFor("weekly", now, user.monthStartDay);

      // "Don't count in totals" categories: money moved, not spent.
      const excluded = new Set(await deps.getExcludedCategorySlugs(user.userId));

      // Spend per cycle kind — fetched once each, not per budget.
      const monthlySpend = withoutExcluded(
        await deps.getCycleSpend(user.userId, monthly.start, monthly.end),
        excluded,
      );
      const weeklySpend = budgets.some((b) => b.period === "weekly")
        ? withoutExcluded(await deps.getCycleSpend(user.userId, weekly.start, weekly.end), excluded)
        : { overall: 0, byCategory: {} as Record<string, number> };

      const descriptors: Array<AlertDescriptor & { cycleKey: string }> = [];

      for (const b of budgets) {
        const cycle = b.period === "weekly" ? weekly : monthly;
        const spendSet = b.period === "weekly" ? weeklySpend : monthlySpend;
        const spend = b.scope === "overall"
          ? spendSet.overall
          : spendSet.byCategory[b.category_slug ?? ""] ?? 0;
        const d = evaluateBudget(b, spend, cycle);
        if (d) descriptors.push({ ...d, cycleKey: cycle.key });
      }

      const history = (await deps.getCategoryHistory(user.userId, monthly))
        .filter((h) => !excluded.has(h.categorySlug));
      for (const d of detectInsights(history, monthly)) {
        descriptors.push({ ...d, cycleKey: monthly.key });
      }

      // Drop anything already sent for this cycle. Fetched even when there
      // are no fresh descriptors, and tokens fetched once up front, because
      // the weekly recap below must still run (and still needs both) when
      // no threshold alert fired this cycle.
      const sent = await deps.listSentAlerts(user.userId, [monthly.key, weekly.key]);
      const seen = new Set(sent.map(dedupKey));
      const fresh = descriptors.filter((d) => !seen.has(dedupKey(d)));
      const tokensForRecap = await deps.getPushTokens(user.userId);

      if (fresh.length > 0) {
        const alertRows: AlertRow[] = fresh.map((d) => ({
          user_id: user.userId,
          budget_id: d.budgetId,
          kind: d.kind,
          cycle_key: d.cycleKey,
          category_slug: d.categorySlug,
          meta: d.meta,
        }));

        if (tokensForRecap.length === 0) {
          // Nothing can be delivered — record so the dedup filter still applies.
          await deps.recordAlerts(user.userId, alertRows);
        } else {
          // ONE push per user: join the top few lines, noting any hidden overflow.
          const shown = fresh.slice(0, 3);
          const hidden = fresh.length - shown.length;
          const body = shown
            .map((d) => alertLine(d, categoryLabel(d.categorySlug), user.locale))
            .join(" · ") + (hidden > 0 ? ` +${hidden} ${t("more", user.locale)}` : "");

          // Send BEFORE recording: for a once-daily job, a duplicate
          // notification (if recording fails after a successful send) is far
          // less harmful than an alert that silently never gets delivered
          // because it was already marked as sent before the push actually
          // went out.
          await deps.sendPush(
            tokensForRecap.map((to) => ({
              to,
              title: t("budgetCheck", user.locale),
              body,
              data: { url: "/budgets" },
            })),
          );
          await deps.recordAlerts(user.userId, alertRows);
          notified++;
        }
      }

      // --- Weekly recap: a standing digest on the first run of a new week. ---
      // Sent independently of thresholds (it is a status report, not an
      // alarm) as a SEPARATE push from the one above, and deduped by the
      // weekly cycle key via the same `budget_alerts` ledger (kind: "recap",
      // budget_id/category_slug: null), so it fires at most once per week.
      //
      // Gated to the first 24h of the weekly cycle (normally Saturday) so it
      // reads as a start-of-week digest rather than firing whenever a user
      // happens to first run the check that week. Accepted tradeoff: if the
      // daily job is down through that whole window, the recap is skipped
      // for that week entirely (the dedup ledger prevents it firing late).
      const isWeekStart = now.getTime() - weekly.start.getTime() < 86_400_000;
      if (isWeekStart && budgets.length > 0) {
        const recapKey = dedupKey({ budgetId: null, kind: "recap", cycleKey: weekly.key, categorySlug: null });
        const alreadySent = seen.has(recapKey);
        if (!alreadySent) {
          // Full set of lines, highest percentage-of-cap first (most relevant
          // to the user) — this complete list is what gets RECORDED below.
          const lines = budgets
            .map((b) => {
              const set = b.period === "weekly" ? weeklySpend : monthlySpend;
              const spend = b.scope === "overall"
                ? set.overall
                : set.byCategory[b.category_slug ?? ""] ?? 0;
              const pct = b.amount > 0 ? Math.round((spend / b.amount) * 100) : 0;
              return { label: categoryLabel(b.category_slug), pct };
            })
            .sort((a, b) => b.pct - a.pct)
            .map((s) => `${s.label} ${s.pct}%`);

          // Cap the PUSH BODY only (same rationale as the alert path above: a
          // user with many budgets would otherwise get a push body the OS
          // truncates unreadably). The recorded meta below keeps every line.
          const shown = lines.slice(0, 4);
          const hidden = lines.length - shown.length;
          const body = shown.join(" · ") + (hidden > 0 ? ` +${hidden} ${t("more", user.locale)}` : "");

          // Send BEFORE recording, same rationale as the alert push above.
          if (tokensForRecap.length > 0) {
            await deps.sendPush(tokensForRecap.map((to) => ({
              to,
              title: "Weekly recap",
              body,
              data: { url: "/budgets" },
            })));
          }
          await deps.recordAlerts(user.userId, [{
            user_id: user.userId,
            budget_id: null,
            kind: "recap",
            cycle_key: weekly.key,
            category_slug: null,
            meta: { lines },
          }]);
        }
      }
    } catch (_e) {
      continue;
    }
  }

  return json({ ok: true, users: users.length, notified }, 200);
}

// --- Production wiring (skipped under test, which imports the handler only) ---
if (import.meta.main) {
  const DAY_MS = 86_400_000;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  // Fetch every row of a query in pages of 1000 (PostgREST's default row cap),
  // looping until a page comes back short. Avoids silently truncating a heavy
  // user's transactions to the first page.
  async function fetchAllPages<T>(
    build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  ): Promise<T[]> {
    const pageSize = 1000;
    const all: T[] = [];
    let offset = 0;
    for (;;) {
      const { data, error } = await build(offset, offset + pageSize - 1);
      if (error) throw new Error(error.message);
      const page = data ?? [];
      all.push(...page);
      if (page.length < pageSize) break;
      offset += pageSize;
    }
    return all;
  }

  const deps: BudgetCheckDeps = {
    serviceRoleKey: Deno.env.get("BUDGET_CHECK_SECRET") ?? "",
    now: () => new Date(),

    async listActiveUsers() {
      // Users holding at least one budget. Insight-only users are out of scope
      // for v1 delivery: without a budget there is no opt-in signal to notify.
      //
      // There is no FK between budgets and profiles (both independently
      // reference auth.users), so PostgREST cannot embed profiles!inner off
      // budgets — that previously failed with PGRST200 and (since the error
      // was discarded) silently produced zero active users. Do it as two
      // plain queries instead, joined in JS.
      const { data: budgetRows, error: budgetsError } = await supabase
        .from("budgets")
        .select("user_id");
      if (budgetsError) throw new Error(budgetsError.message);
      const ids = [...new Set((budgetRows ?? []).map((r) => r.user_id as string))];
      if (ids.length === 0) return [];

      const { data: profileRows, error: profilesError } = await supabase
        .from("profiles")
        .select("id, month_start_day, locale")
        .in("id", ids);
      if (profilesError) throw new Error(profilesError.message);

      const profiles = new Map(
        (profileRows ?? []).map((p) => [
          p.id as string,
          p as { month_start_day?: number; locale?: string },
        ]),
      );
      return ids.map((id) => {
        const p = profiles.get(id);
        return {
          userId: id,
          monthStartDay: p?.month_start_day ?? 1,
          locale: p?.locale ?? "en",
        };
      });
    },

    async listBudgets(userId) {
      const { data } = await supabase
        .from("budgets")
        .select("id, scope, category_slug, period, amount, warn_pct")
        .eq("user_id", userId);
      return (data ?? []).map((b) => ({ ...b, amount: Number(b.amount) })) as BudgetRow[];
    },

    async getCycleSpend(userId, start, end) {
      // Loan money (lent / paid back) is never spending — dropped by the
      // shared rule; the forgiveness expense stays (it IS spending).
      const rows = withoutLoanMoney(
        await fetchAllPages<
          { amount: number; category_slug: string; loan_id: string | null; loan_role: string | null }
        >((from, to) =>
          supabase
            .from("transactions")
            .select("amount, category_slug, loan_id, loan_role")
            .eq("user_id", userId)
            .eq("status", "confirmed")
            .eq("type", "expense")
            .eq("is_internal_transfer", false)
            .gte("occurred_at", start.toISOString())
            .lt("occurred_at", end.toISOString())
            .range(from, to)
        ),
      );
      let overall = 0;
      const byCategory: Record<string, number> = {};
      for (const t of rows) {
        const amt = Number(t.amount) || 0;
        overall += amt;
        byCategory[t.category_slug] = (byCategory[t.category_slug] ?? 0) + amt;
      }
      return { overall, byCategory };
    },

    async getCategoryHistory(userId, cycle) {
      // Trailing 3 months before this cycle started, for the baseline average.
      const histStart = new Date(cycle.start);
      histStart.setUTCMonth(histStart.getUTCMonth() - 3);
      const rows = withoutLoanMoney(await fetchAllPages<
        { amount: number; category_slug: string; occurred_at: string; loan_id: string | null; loan_role: string | null }
      >(
        (from, to) =>
          supabase
            .from("transactions")
            .select("amount, category_slug, occurred_at, loan_id, loan_role")
            .eq("user_id", userId)
            .eq("status", "confirmed")
            .eq("type", "expense")
            .eq("is_internal_transfer", false)
            .gte("occurred_at", histStart.toISOString())
            .lt("occurred_at", cycle.end.toISOString())
            .range(from, to),
      ));

      // Anchor the trailing-7-day "frequency" window to NOW (the injected
      // clock, not the real one — keeps this testable/consistent with the
      // rest of the handler), not cycle.end: for a monthly cycle, cycle.end
      // is the EXCLUSIVE end (start of next month) — a future date — which
      // put weekStart in the last week of the month instead of the trailing
      // week from today, leaving weekCount at 0 for most of the month.
      const now = deps.now();
      const weekStart = new Date(now.getTime() - 7 * DAY_MS);
      const acc = new Map<string, {
        cycleSpend: number;
        histSpend: number;
        weekCount: number;
        histCount: number;
        /** Earliest occurred_at seen for this category BEFORE cycle.start. */
        earliestHistAt: Date | null;
      }>();
      for (const t of rows) {
        const at = new Date(t.occurred_at);
        const amt = Number(t.amount) || 0;
        const e = acc.get(t.category_slug) ??
          { cycleSpend: 0, histSpend: 0, weekCount: 0, histCount: 0, earliestHistAt: null as Date | null };
        if (at >= cycle.start) {
          e.cycleSpend += amt;
        } else {
          e.histSpend += amt;
          e.histCount++;
          if (e.earliestHistAt === null || at < e.earliestHistAt) e.earliestHistAt = at;
        }
        if (at >= weekStart) e.weekCount++;
        acc.set(t.category_slug, e);
      }

      // A fixed /3 (months) and /13 (weeks) divisor assumes 3 months of
      // history for every category. A user (or category) only a few weeks
      // old gets a diluted baseline 2-3x too small, so ordinary spending
      // reads as a huge spike/frequency anomaly. Instead, derive the divisor
      // from the REAL observed span for that category (earliest history row
      // seen -> cycle.start), clamped to a sane 1-3 month / 1-13 week range.
      const MIN_MONTHS = 1;
      const MAX_MONTHS = 3;
      const MIN_WEEKS = 1;
      const MAX_WEEKS = 13;
      // Below ~2 observed months there simply isn't enough signal for a
      // trustworthy baseline at all — omit the category entirely rather than
      // publish a shaky one that can still trip a false spike.
      const MIN_OBSERVED_MONTHS = 2;
      const APPROX_DAYS_PER_MONTH = 30;

      const out: CategoryHistory[] = [];
      for (const [categorySlug, e] of acc.entries()) {
        // No history before this cycle at all -> brand-new category, skip.
        if (e.earliestHistAt === null) continue;
        const spanDays = (cycle.start.getTime() - e.earliestHistAt.getTime()) / DAY_MS;
        const observedMonths = spanDays / APPROX_DAYS_PER_MONTH;
        if (observedMonths < MIN_OBSERVED_MONTHS) continue;
        const months = Math.min(MAX_MONTHS, Math.max(MIN_MONTHS, observedMonths));
        const weeks = Math.min(MAX_WEEKS, Math.max(MIN_WEEKS, spanDays / 7));
        out.push({
          categorySlug,
          cycleSpend: e.cycleSpend,
          avg3mMonthly: e.histSpend / months,
          weekCount: e.weekCount,
          avgWeekCount: e.histCount / weeks,
        });
      }
      return out;
    },

    async listSentAlerts(userId, cycleKeys) {
      const { data } = await supabase
        .from("budget_alerts")
        .select("budget_id, kind, cycle_key, category_slug")
        .eq("user_id", userId)
        .in("cycle_key", cycleKeys);
      return (data ?? []) as SentAlert[];
    },

    async recordAlerts(_userId, rows) {
      // Plain insert, not upsert: budget_alerts_dedup_idx is an EXPRESSION
      // index (coalesce(...) on budget_id/category_slug), and PostgREST's
      // onConflict only accepts column names, so it can't target it — an
      // upsert here silently targets the PRIMARY KEY (a fresh uuid per row)
      // instead and never actually collides. With a plain insert, a genuine
      // duplicate raises 23505 against the real dedup index; since the push
      // was already sent by the time we get here, that IS the desired
      // outcome (already recorded for this cycle), so treat it as success.
      //
      // Row-by-row, not one batched insert: a single-statement multi-row
      // insert aborts the WHOLE batch on one 23505, so one already-recorded
      // alert would silently drop every OTHER fresh alert too, and those
      // would re-fire tomorrow. Insert individually so each row's outcome is
      // independent.
      for (const row of rows) {
        const { error } = await supabase.from("budget_alerts").insert(row);
        if (error && error.code !== "23505") throw new Error(error.message);
      }
    },

    async getPushTokens(userId) {
      const { data } = await supabase
        .from("push_tokens")
        .select("token")
        .eq("user_id", userId);
      return (data ?? []).map((r: { token: string }) => r.token);
    },

    async getCategoryLabels(userId, locale) {
      // Global built-ins (user_id is null) PLUS this user's own custom rows —
      // both are valid categories a user's transactions/budgets can reference.
      const { data, error } = await supabase
        .from("categories")
        .select("slug, name_en, name_ar")
        .or(`user_id.is.null,user_id.eq.${userId}`);
      if (error) throw new Error(error.message);
      const out: Record<string, string> = {};
      for (const c of (data ?? []) as { slug: string; name_en: string; name_ar: string }[]) {
        out[c.slug] = locale === "ar" ? c.name_ar : c.name_en;
      }
      return out;
    },

    async getExcludedCategorySlugs(userId) {
      // Custom categories only: the flag lives on the user's own rows.
      const { data, error } = await supabase
        .from("categories")
        .select("slug")
        .eq("user_id", userId)
        .eq("exclude_from_totals", true);
      // Degrade to "nothing excluded" (e.g. column not migrated yet) rather
      // than skipping this user's whole budget check.
      if (error) return [];
      return ((data ?? []) as { slug: string }[]).map((c) => c.slug);
    },

    async sendPush(messages) {
      await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(messages),
      });
    },
  };

  Deno.serve((req) => handleBudgetCheck(req, deps));
}
