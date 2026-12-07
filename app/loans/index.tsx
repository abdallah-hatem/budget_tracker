import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Screen, AppText, Money, PressableScale, EmptyState } from '@/src/ui';
import { useSession } from '@/src/features/auth/SessionProvider';
import { useLoans } from '@/src/features/loans/useLoans';
import { LoanCard } from '@/src/features/loans/LoanCard';
import { LendSheet, RepaySheet } from '@/src/features/loans/LoanSheets';
import { useDataSync } from '@/src/features/sync/dataSync';
import { fill } from '@/src/features/categoryView/labels';
import { C } from '@/src/features/loans/tokens';
import { t } from '@/src/lib/i18n';
import type { LoanView } from '@/src/features/loans/math';
import type { Locale } from '@/src/types';

/** Loans (mockup B · Loan cards): what friends owe you, one card per loan. */
export default function LoansScreen() {
  const router = useRouter();
  const { profile } = useSession();
  const locale: Locale = profile?.locale ?? 'en';
  const { groups, summary, accounts, loading, refresh, views, today } = useLoans();
  const { notifyTxnsChanged } = useDataSync();
  const [filter, setFilter] = useState<'open' | 'closed'>('open');
  const [lendOpen, setLendOpen] = useState(false);
  const [repayFor, setRepayFor] = useState<LoanView | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const accountName = useCallback(
    (v: LoanView) => accounts.find((a) => a.id === v.lend?.account_id)?.name ?? null,
    [accounts],
  );

  const afterWrite = useCallback(() => {
    setLendOpen(false);
    setRepayFor(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    notifyTxnsChanged();
    void refresh();
  }, [notifyTxnsChanged, refresh]);

  const list = filter === 'open' ? groups.open : groups.closed;
  const nothingYet = !loading && views.length === 0;

  return (
    <Screen scroll padded>
      <View style={{ gap: 16, paddingTop: 6 }}>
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
          <AppText weight="bold" style={{ fontSize: 18, flex: 1 }}>
            {t('loans.title', locale)}
          </AppText>
        </View>

        {nothingYet ? (
          <View style={{ paddingVertical: 40 }}>
            <EmptyState emoji="🤝" title={t('loans.emptyTitle', locale)} subtitle={t('loans.emptyBody', locale)} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, backgroundColor: C.surface, borderRadius: 18, padding: 14, gap: 4 }}>
                <AppText className="text-ink2" style={{ fontSize: 12 }}>
                  {t('loans.stillOwed', locale)}
                </AppText>
                <Money testID="loans-owed" amount={summary.owed} tone="ink" sign="none" size={22} numberOfLines={1} adjustsFontSizeToFit />
              </View>
              <View style={{ flex: 1, backgroundColor: C.surface, borderRadius: 18, padding: 14, gap: 4 }}>
                <AppText className="text-ink2" style={{ fontSize: 12 }}>
                  {t('loans.paidBack', locale)}
                </AppText>
                <Money testID="loans-paid-back" amount={summary.paidBack} tone="accent" sign="none" size={22} numberOfLines={1} adjustsFontSizeToFit />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['open', 'closed'] as const).map((f) => {
                const active = filter === f;
                return (
                  <PressableScale
                    key={f}
                    testID={`loans-filter-${f}`}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => {});
                      setFilter(f);
                    }}
                    style={{
                      height: 36,
                      borderRadius: 18,
                      paddingHorizontal: 14,
                      justifyContent: 'center',
                      backgroundColor: active ? C.ink : C.surface,
                    }}
                  >
                    <AppText weight={active ? 'bold' : 'semibold'} style={{ fontSize: 13, color: active ? C.canvas : C.ink2 }}>
                      {fill(t(f === 'open' ? 'loans.open' : 'loans.closed', locale), {
                        n: f === 'open' ? summary.openCount : summary.closedCount,
                      })}
                    </AppText>
                  </PressableScale>
                );
              })}
            </View>

            {loading && views.length === 0 ? (
              <ActivityIndicator color={C.accent} />
            ) : list.length === 0 ? (
              <AppText className="text-ink3" style={{ fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>
                {filter === 'open' ? t('loans.emptyTitle', locale) : t('loans.emptyClosed', locale)}
              </AppText>
            ) : (
              <View style={{ gap: 10 }}>
                {list.map((v) => (
                  <LoanCard
                    key={v.loan.id}
                    view={v}
                    accountName={accountName(v)}
                    locale={locale}
                    today={today}
                    onPress={() => router.push(`/loans/${v.loan.id}` as Href)}
                    onGotMoneyBack={() => setRepayFor(v)}
                  />
                ))}
              </View>
            )}
          </>
        )}

        <PressableScale
          testID="loans-lend"
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            setLendOpen(true);
          }}
          style={{ height: 54, borderRadius: 16, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <AppText weight="bold" style={{ fontSize: 15, color: C.canvas }}>
            {t('loans.lendMoney', locale)}
          </AppText>
        </PressableScale>
      </View>

      <LendSheet visible={lendOpen} accounts={accounts} locale={locale} onClose={() => setLendOpen(false)} onSaved={afterWrite} />
      <RepaySheet
        visible={repayFor !== null}
        view={repayFor}
        accounts={accounts}
        locale={locale}
        onClose={() => setRepayFor(null)}
        onSaved={afterWrite}
      />
    </Screen>
  );
}
