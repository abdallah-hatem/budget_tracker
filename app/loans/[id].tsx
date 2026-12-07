import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Screen, AppText, Money, PressableScale, EmptyState } from '@/src/ui';
import { useSession } from '@/src/features/auth/SessionProvider';
import { useLoans } from '@/src/features/loans/useLoans';
import { PaidBar, TagChip } from '@/src/features/loans/LoanCard';
import { EditLoanSheet, ForgiveSheet, RepaySheet } from '@/src/features/loans/LoanSheets';
import { deleteLoan, removeRepayment } from '@/src/features/loans/api';
import { metaLine, shortDay } from '@/src/features/loans/labels';
import { fromCents } from '@/src/features/loans/math';
import { useDataSync } from '@/src/features/sync/dataSync';
import { fill } from '@/src/features/categoryView/labels';
import { categoryLabel } from '@/src/features/transactions/display';
import { C } from '@/src/features/loans/tokens';
import { localDayKey } from '@/src/lib/day';
import { formatMoney } from '@/src/lib/money';
import { t } from '@/src/lib/i18n';
import type { Locale, Transaction } from '@/src/types';

/** One loan: its history (lent, each repayment, forgiveness) and its actions. */
export default function LoanScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useSession();
  const locale: Locale = profile?.locale ?? 'en';
  const { views, accounts, loading, refresh, today } = useLoans();
  const { notifyTxnsChanged } = useDataSync();
  const [sheet, setSheet] = useState<'repay' | 'edit' | 'forgive' | null>(null);
  const [busy, setBusy] = useState(false);
  const view = views.find((v) => v.loan.id === id) ?? null;

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const changed = useCallback(() => {
    setSheet(null);
    notifyTxnsChanged();
    void refresh();
  }, [notifyTxnsChanged, refresh]);

  const accountName = (accountId: string | null | undefined) =>
    accounts.find((a) => a.id === accountId)?.name ?? t('loans.deletedAccount', locale);

  function confirmDelete() {
    if (!view || busy) return;
    Alert.alert(t('loans.deleteTitle', locale), t('loans.deleteBody', locale), [
      { text: t('loans.cancel', locale), style: 'cancel' },
      {
        text: t('loans.delete', locale),
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          deleteLoan(view.loan.id)
            .then(() => {
              notifyTxnsChanged();
              router.back();
            })
            .catch(() => Alert.alert(t('loans.error.server', locale)))
            .finally(() => setBusy(false));
        },
      },
    ]);
  }

  function confirmRemove(txn: Transaction) {
    Alert.alert(t('loans.removeRepaymentTitle', locale), t('loans.removeRepaymentBody', locale), [
      { text: t('loans.cancel', locale), style: 'cancel' },
      {
        text: t('loans.removeRepayment', locale),
        style: 'destructive',
        onPress: () => {
          removeRepayment(txn)
            .then(changed)
            .catch(() => Alert.alert(t('loans.error.server', locale)));
        },
      },
    ]);
  }

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 44 }}>
      <Pressable
        onPress={() => router.back()}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}
      >
        <MaterialCommunityIcons name="chevron-left" size={26} color={C.ink} />
      </Pressable>
      <AppText weight="bold" style={{ fontSize: 18, flex: 1 }} numberOfLines={1}>
        {view?.loan.name ?? t('loans.title', locale)}
      </AppText>
    </View>
  );

  if (!view) {
    return (
      <Screen scroll padded>
        <View style={{ gap: 16, paddingTop: 6 }}>
          {header}
          {loading ? <ActivityIndicator color={C.accent} /> : <EmptyState emoji="🤝" title={t('loans.emptyTitle', locale)} />}
        </View>
      </Screen>
    );
  }

  const history: { key: string; label: string; day: string; amount: number; sub: string; txn?: Transaction }[] = [];
  if (view.lend) {
    history.push({
      key: view.lend.id,
      label: t('loans.histLent', locale),
      day: localDayKey(view.lend.occurred_at),
      amount: view.lend.amount,
      sub: accountName(view.lend.account_id),
    });
  }
  for (const r of view.repayments) {
    history.push({
      key: r.id,
      label: t('loans.histBack', locale),
      day: localDayKey(r.occurred_at),
      amount: r.amount,
      sub: accountName(r.account_id),
      txn: r,
    });
  }
  if (view.forgiveness) {
    history.push({
      key: view.forgiveness.id,
      label: t('loans.histForgiven', locale),
      day: localDayKey(view.forgiveness.occurred_at),
      amount: view.forgiveness.amount,
      sub: categoryLabel(view.forgiveness.category_slug, locale),
    });
  }

  const action = (testID: string, label: string, onPress: () => void, tone: 'accent' | 'ink' | 'danger' = 'ink') => (
    <PressableScale
      testID={testID}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={{
        height: 48,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tone === 'accent' ? C.accent : tone === 'danger' ? 'rgba(255,92,108,0.1)' : C.surface,
      }}
    >
      <AppText weight="bold" style={{ fontSize: 14, color: tone === 'accent' ? C.canvas : tone === 'danger' ? C.danger : C.ink }}>
        {label}
      </AppText>
    </PressableScale>
  );

  return (
    <Screen scroll padded>
      <View style={{ gap: 16, paddingTop: 6 }}>
        {header}
        <View style={{ backgroundColor: C.surface, borderRadius: 20, padding: 16, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Money testID="loan-detail-left" amount={fromCents(view.owedC)} tone="ink" sign="none" size={28} />
              <AppText weight="semibold" className="text-ink2" style={{ fontSize: 13 }}>
                {t('loans.left', locale)}
              </AppText>
            </View>
            <TagChip view={view} locale={locale} today={today} />
          </View>
          <AppText className="text-ink2" style={{ fontSize: 12 }}>
            {fill(t('loans.of', locale), { amount: formatMoney(fromCents(view.lentC), { sign: 'none' }) })}
          </AppText>
          <PaidBar pct={view.paidPct} />
          <AppText className="text-ink2" style={{ fontSize: 12 }}>
            {metaLine(view.lentDay, view.lend ? accounts.find((a) => a.id === view.lend?.account_id)?.name ?? null : null, locale, today)}
          </AppText>
          {view.loan.note ? (
            <AppText className="text-ink2" style={{ fontSize: 13 }}>
              {view.loan.note}
            </AppText>
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          {view.open ? action('loan-action-repay', t('loans.gotMoneyBack', locale), () => setSheet('repay'), 'accent') : null}
          {view.open ? action('loan-action-forgive', t('loans.forgive', locale), () => setSheet('forgive')) : null}
          {action('loan-action-edit', t('loans.edit', locale), () => setSheet('edit'))}
          {action('loan-action-delete', t('loans.delete', locale), confirmDelete, 'danger')}
        </View>

        <AppText weight="semibold" className="text-ink3" style={{ fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' }}>
          {t('loans.history', locale)}
        </AppText>
        <View style={{ backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6 }}>
          {history.map((h) => (
            <View
              key={h.key}
              testID={`loan-history-${h.key}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}
            >
              <View style={{ flex: 1 }}>
                <AppText weight="semibold" style={{ fontSize: 14 }}>
                  {h.label}
                </AppText>
                <AppText className="text-ink2" style={{ fontSize: 12 }}>
                  {`${shortDay(h.day, today)} · ${h.sub}`}
                </AppText>
              </View>
              <Money amount={h.amount} tone={h.txn ? 'accent' : 'ink'} sign={h.txn ? 'always' : 'none'} size={15} />
              {/* A forgiven loan's repayments are fixed: removing one would reopen it with no way to forgive again. */}
              {h.txn && !view.forgiveness ? (
                <Pressable
                  testID={`loan-remove-${h.key}`}
                  onPress={() => confirmRemove(h.txn as Transaction)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('loans.removeRepayment', locale)}
                >
                  <MaterialCommunityIcons name="close-circle-outline" size={20} color={C.ink3} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      </View>

      <RepaySheet visible={sheet === 'repay'} view={view} accounts={accounts} locale={locale} onClose={() => setSheet(null)} onSaved={changed} />
      <ForgiveSheet visible={sheet === 'forgive'} view={view} locale={locale} onClose={() => setSheet(null)} onSaved={changed} />
      <EditLoanSheet visible={sheet === 'edit'} view={view} locale={locale} onClose={() => setSheet(null)} onSaved={changed} />
    </Screen>
  );
}
