import React, { useCallback } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText, Money, PressableScale } from '../../ui';
import { t } from '../../lib/i18n';
import { fill } from '../categoryView/labels';
import { useLoans } from './useLoans';
import { C } from './tokens';
import type { Locale } from '../../types';
import type { LoansSummary } from './math';

/**
 * Home's small "Owed to you" row (decision 18): current state, so it shows in
 * every month view, and only while something is owed. Hide amounts masks the
 * total (Money does it); the overdue count stays visible.
 */
export function OwedToYouRow({ locale }: { locale: Locale }) {
  const { summary, refresh } = useLoans();
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  return <OwedToYouRowView summary={summary} locale={locale} />;
}

export function OwedToYouRowView({ summary, locale }: { summary: LoansSummary; locale: Locale }) {
  const router = useRouter();
  if (summary.owed <= 0) return null;
  return (
    <PressableScale
      testID="home-owed-to-you"
      accessibilityRole="button"
      onPress={() => router.push('/loans' as Href)}
      style={{
        backgroundColor: C.surface,
        borderRadius: 18,
        paddingHorizontal: 16,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 20,
      }}
    >
      <MaterialCommunityIcons name="hand-coin-outline" size={20} color={C.accent} />
      <AppText weight="semibold" style={{ fontSize: 14, flex: 1 }}>
        {t('loans.owedToYou', locale)}
      </AppText>
      {summary.overdueCount > 0 ? (
        <View testID="home-owed-overdue" style={{ backgroundColor: C.dangerSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
          <AppText weight="bold" style={{ fontSize: 11, color: C.danger }}>
            {fill(t('loans.overdueCount', locale), { n: summary.overdueCount })}
          </AppText>
        </View>
      ) : null}
      <Money testID="home-owed-amount" amount={summary.owed} tone="ink" sign="none" size={16} />
      <MaterialCommunityIcons name="chevron-right" size={20} color={C.ink3} />
    </PressableScale>
  );
}
