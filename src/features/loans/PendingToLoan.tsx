/**
 * Pending review → "Add to loans" (spec 2026-12-08).
 *
 *   - an expense opens the Lend sheet with that item already picked (a new loan);
 *   - an income opens a short chooser of open loans (friend + what's left),
 *     then the Got money back form with the item already picked — in the SAME
 *     sheet (one Modal: iOS won't present a second Modal while the first is
 *     still dismissing). Loans the item can't fit (more than is owed, dated
 *     before the loan) are shown disabled with the reason;
 *   - no open loans, or none it fits: says so.
 *
 * Saving links the item and confirms it in the same write (it leaves the
 * Pending list and the badge). Closing at any step leaves it pending and
 * untouched — nothing is written before Save.
 */
import React, { useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AppText, PressableScale } from '../../ui';
import { t } from '../../lib/i18n';
import { excludedFromTotalsSlugs, SYSTEM_CATEGORIES } from '../../lib/categories';
import { useDataSync } from '../sync/dataSync';
import { fill } from '../categoryView/labels';
import { formatMoney } from '../../lib/money';
import { LendSheet, RepayForm, SheetFrame, repayTitle } from './LoanSheets';
import { errorText } from './labels';
import { canLink, fromCents, toCents, validateRepayment, type LoanError, type LoanView } from './math';
import { useLoans } from './useLoans';
import { C } from './tokens';
import type { Locale, Transaction } from '../../types';

const SYSTEM: ReadonlySet<string> = new Set(SYSTEM_CATEGORIES.map((c) => c.slug));

/** May this pending item be offered "Add to loans"? Same rules as the pick lists. */
export function canAddToLoans(txn: Transaction, today: Date = new Date()): boolean {
  return txn.status === 'pending' && canLink(txn, txn.type, today, excludedFromTotalsSlugs(), SYSTEM);
}

/** Why `txn` can't be money back on `view` (null: it fits). Same rule the Save uses. */
export function repaymentMisfit(view: LoanView, txn: Transaction, today: Date): LoanError | null {
  return validateRepayment(view, toCents(txn.amount), new Date(txn.occurred_at), today);
}

function misfitText(code: LoanError, locale: Locale): string {
  if (code === 'overOwed') return t('loans.misfitOverOwed', locale);
  if (code === 'beforeLend') return t('loans.misfitBeforeLend', locale);
  return errorText(code, locale);
}

export function PendingToLoan({
  txn,
  locale,
  onClose,
  onSaved,
}: {
  /** The pending item; the flow is mounted only while one is chosen. */
  txn: Transaction;
  locale: Locale;
  /** Cancelled: the item stays pending, untouched. */
  onClose: () => void;
  /** Linked (and so confirmed). */
  onSaved: () => void;
}) {
  const { groups, accounts, loading, today } = useLoans();
  const { notifyTxnsChanged } = useDataSync();
  const [loan, setLoan] = useState<LoanView | null>(null);

  const saved = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    notifyTxnsChanged();
    onSaved();
  };

  if (txn.type === 'expense') {
    return <LendSheet visible accounts={accounts} locale={locale} initialPick={txn} onClose={onClose} onSaved={saved} />;
  }

  // One Modal for the whole income flow: the frame stays, its content switches.
  if (loan) {
    return (
      <SheetFrame visible onClose={onClose} title={repayTitle(loan, locale)} testID="repay-sheet">
        <RepayForm active view={loan} accounts={accounts} locale={locale} initialPick={txn} onSaved={saved} />
      </SheetFrame>
    );
  }

  const open = groups.open;
  const rows = open.map((v) => ({ v, misfit: repaymentMisfit(v, txn, today) }));
  const anyFits = rows.some((r) => r.misfit === null);

  return (
    <SheetFrame visible onClose={onClose} title={t('loans.addToLoans', locale)} testID="pending-loan-chooser">
      {loading && open.length === 0 ? null : open.length === 0 ? (
        <AppText testID="pending-loan-none" className="text-ink2" style={{ fontSize: 14, lineHeight: 20 }}>
          {t('loans.noOpenLoans', locale)}
        </AppText>
      ) : (
        <View style={{ gap: 8 }}>
          {anyFits ? (
            <AppText className="text-ink2" style={{ fontSize: 13 }}>
              {t('loans.chooseLoan', locale)}
            </AppText>
          ) : (
            <AppText testID="pending-loan-nofit" className="text-ink2" style={{ fontSize: 14, lineHeight: 20 }}>
              {t('loans.noLoanFits', locale)}
            </AppText>
          )}
          {rows.map(({ v, misfit }) => (
            <PressableScale
              key={v.loan.id}
              testID={`pending-loan-choose-${v.loan.id}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: misfit !== null }}
              disabled={misfit !== null}
              onPress={() => setLoan(v)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 52,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 14,
                backgroundColor: C.surface,
                opacity: misfit ? 0.5 : 1,
              }}
            >
              <View style={{ flex: 1 }}>
                <AppText weight="semibold" numberOfLines={1} style={{ fontSize: 15 }}>
                  {v.loan.name}
                </AppText>
                {misfit ? (
                  <AppText testID={`pending-loan-misfit-${v.loan.id}`} style={{ fontSize: 12, color: C.warning }}>
                    {misfitText(misfit, locale)}
                  </AppText>
                ) : null}
              </View>
              <AppText className="text-ink2" style={{ fontSize: 13 }}>
                {fill(t('loans.leftAmount', locale), { amount: formatMoney(fromCents(v.owedC), { sign: 'none' }) })}
              </AppText>
            </PressableScale>
          ))}
        </View>
      )}
    </SheetFrame>
  );
}
