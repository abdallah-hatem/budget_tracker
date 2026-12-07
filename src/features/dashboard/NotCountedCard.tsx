import React from 'react';
import { Text, View } from 'react-native';
import { Card } from '../../ui/Card';
import { Money } from '../../ui/Money';
import { SectionLabel } from '../../ui/SectionLabel';
import { t, isRTL } from '../../lib/i18n';
import { FONT } from '../../lib/font';
import type { Locale } from '../../types';
import type { NotCounted } from './summary';

const INK3 = '#6B7672';

/** One "amount label" segment, e.g. "−E£ 100,000.00 out". */
function Segment({ amount, sign, label, rtl, testID }: {
  amount: number;
  sign: 'always' | 'none';
  label: string;
  rtl: boolean;
  testID: string;
}) {
  return (
    <View testID={testID} style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'baseline', gap: 4 }}>
      <Money amount={amount} tone="ink2" sign={sign} size={13} />
      <Text style={{ fontFamily: FONT.jakartaMd, fontSize: 12, color: INK3 }}>{label}</Text>
    </View>
  );
}

const Dot = () => <Text style={{ fontSize: 12, color: INK3 }}>·</Text>;

/**
 * Dashboard "Not counted" line: the month's money in "Don't count in totals"
 * categories — out, back, gain recognised this month (only when > 0), then
 * the balances at the month's end, each on its own line and only when > 0:
 * "still invested" (paid in, not back yet) and "still to pay" (received ahead
 * of payments in a "Count profit as income: off" category, e.g. a gameya).
 * A month mixing both kinds shows both lines; they are never netted, since
 * money owed on one category and money tied up in another are separate facts.
 * Rendered only when the month has such rows.
 */
export function NotCountedCard({ value, locale }: { value: NotCounted; locale: Locale }) {
  const rtl = isRTL(locale);
  const segments: React.ReactNode[] = [];
  if (value.out > 0) {
    segments.push(
      <Segment key="out" testID="not-counted-out" amount={-value.out} sign="always" label={t('notCounted.out', locale)} rtl={rtl} />,
    );
  }
  if (value.back > 0) {
    segments.push(
      <Segment key="back" testID="not-counted-back" amount={value.back} sign="always" label={t('notCounted.back', locale)} rtl={rtl} />,
    );
  }
  if (value.gain > 0) {
    segments.push(
      <Segment key="gain" testID="not-counted-gain" amount={value.gain} sign="always" label={t('notCounted.gain', locale)} rtl={rtl} />,
    );
  }

  return (
    <Card testID="not-counted-card" style={{ marginBottom: 28, gap: 8 }}>
      <SectionLabel>{t('notCounted.title', locale)}</SectionLabel>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {segments.flatMap((s, i) => (i === 0 ? [s] : [<Dot key={`dot-${i}`} />, s]))}
      </View>
      {value.invested > 0 && (
        <Segment
          testID="not-counted-invested"
          amount={value.invested}
          sign="none"
          label={t('notCounted.invested', locale)}
          rtl={rtl}
        />
      )}
      {value.toPay > 0 && (
        <Segment
          testID="not-counted-to-pay"
          amount={value.toPay}
          sign="none"
          label={t('notCounted.toPay', locale)}
          rtl={rtl}
        />
      )}
    </Card>
  );
}
