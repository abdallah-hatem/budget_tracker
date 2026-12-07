/**
 * Pending review → "Add to loans" (spec 2026-12-08).
 *
 *   - an expense opens the Lend sheet with that item already picked (a new loan);
 *   - an income opens a short chooser of open loans (friend + what's left),
 *     then the Got money back sheet with the item already picked;
 *   - no open loans: says so, offers nothing else.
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
import { LendSheet, RepaySheet, SheetFrame } from './LoanSheets';
import { canLink, fromCents, type LoanView } from './math';
import { useLoans } from './useLoans';
import { C } from './tokens';
import type { Locale, Transaction } from '../../types';

const SYSTEM: ReadonlySet<string> = new Set(SYSTEM_CATEGORIES.map((c) => c.slug));

/** May this pending item be offered "Add to loans"? Same rules as the pick lists. */
export function canAddToLoans(txn: Transaction, today: Date = new Date()): boolean {
  return txn.status === 'pending' && canLink(txn, txn.type, today, excludedFromTotalsSlugs(), SYSTEM);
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
  const { groups, accounts, loading } = useLoans();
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

  if (loan) {
    return (
      <RepaySheet
        visible
        view={loan}
        accounts={accounts}
        locale={locale}
        initialPick={txn}
        onClose={onClose}
        onSaved={saved}
      />
    );
  }

  return (
    <SheetFrame visible onClose={onClose} title={t('loans.addToLoans', locale)} testID="pending-loan-chooser">
      {loading && groups.open.length === 0 ? null : groups.open.length === 0 ? (
        <AppText testID="pending-loan-none" className="text-ink2" style={{ fontSize: 14, lineHeight: 20 }}>
          {t('loans.noOpenLoans', locale)}
        </AppText>
      ) : (
        <View style={{ gap: 8 }}>
          <AppText className="text-ink2" style={{ fontSize: 13 }}>
            {t('loans.chooseLoan', locale)}
          </AppText>
          {groups.open.map((v) => (
            <PressableScale
              key={v.loan.id}
              testID={`pending-loan-choose-${v.loan.id}`}
              accessibilityRole="button"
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
              }}
            >
              <AppText weight="semibold" numberOfLines={1} style={{ fontSize: 15, flex: 1 }}>
                {v.loan.name}
              </AppText>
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
