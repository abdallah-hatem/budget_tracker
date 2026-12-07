import React from 'react';
import { View } from 'react-native';
import { AppText, Money, PressableScale } from '../../ui';
import { t } from '../../lib/i18n';
import { fill } from '../categoryView/labels';
import { formatMoney } from '../../lib/money';
import { useAmountsHidden } from '../privacy/useAmountsHidden';
import { metaLine, tagLabel, tagTone, type TagTone } from './labels';
import { fromCents, type LoanView } from './math';
import { C } from './tokens';
import type { Locale } from '../../types';

// Chip colours by role (Midnight Emerald: danger / warning / accent soft tints).
const CHIP: Record<TagTone, { bg: string; fg: string }> = {
  danger: { bg: C.dangerSoft, fg: C.danger },
  warning: { bg: C.warningSoft, fg: C.warning },
  accent: { bg: C.accentSoft, fg: C.accent },
  neutral: { bg: C.overlay, fg: C.ink2 },
};

export function TagChip({ view, locale, today }: { view: LoanView; locale: Locale; today: Date }) {
  const tone = CHIP[tagTone(view.tag)];
  return (
    <View
      testID={`loan-tag-${view.loan.id}`}
      style={{ backgroundColor: tone.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}
    >
      <AppText weight="bold" style={{ fontSize: 12, color: tone.fg }}>
        {tagLabel(view.tag, locale, today)}
      </AppText>
    </View>
  );
}

/** The paid-back bar (emerald fill on the overlay track). */
export function PaidBar({ pct }: { pct: number }) {
  return (
    <View className="bg-overlay" style={{ height: 8, borderRadius: 4, overflow: 'hidden' }}>
      <View className="bg-accent" style={{ height: 8, borderRadius: 4, width: `${pct}%` }} />
    </View>
  );
}

/** One loan on the Loans screen (mockup B · Loan cards). */
export function LoanCard({
  view,
  accountName,
  locale,
  today,
  onPress,
  onGotMoneyBack,
}: {
  view: LoanView;
  accountName: string | null;
  locale: Locale;
  today: Date;
  onPress: () => void;
  onGotMoneyBack: () => void;
}) {
  const hidden = useAmountsHidden();
  const total = fromCents(view.lentC);
  return (
    <PressableScale
      testID={`loan-card-${view.loan.id}`}
      onPress={onPress}
      accessibilityRole="button"
      style={{ backgroundColor: C.surface, borderRadius: 20, padding: 16, gap: 10 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <AppText weight="bold" style={{ fontSize: 16, flexShrink: 1 }} numberOfLines={1}>
          {view.loan.name}
        </AppText>
        <TagChip view={view} locale={locale} today={today} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <Money testID={`loan-left-${view.loan.id}`} amount={fromCents(view.owedC)} tone="ink" sign="none" size={24} />
          <AppText weight="semibold" className="text-ink2" style={{ fontSize: 13 }}>
            {t('loans.left', locale)}
          </AppText>
        </View>
        <AppText className="text-ink2" style={{ fontSize: 12 }}>
          {fill(t('loans.of', locale), { amount: hidden ? '•••' : formatMoney(total, { sign: 'none' }) })}
        </AppText>
      </View>
      <PaidBar pct={view.paidPct} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <AppText className="text-ink2" style={{ fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
          {metaLine(view.lentDay, accountName, locale, today)}
        </AppText>
        {view.open ? (
          <PressableScale
            testID={`loan-got-back-${view.loan.id}`}
            onPress={onGotMoneyBack}
            accessibilityRole="button"
            style={{ backgroundColor: C.overlay, height: 44, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' }}
          >
            <AppText weight="bold" className="text-accent" style={{ fontSize: 13 }}>
              {t('loans.gotMoneyBack', locale)}
            </AppText>
          </PressableScale>
        ) : null}
      </View>
    </PressableScale>
  );
}
