/**
 * Small presentational pieces shared by the two category screens
 * (app/category/[slug]/index.tsx and [month].tsx). Render only — every number
 * comes from compute.ts.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { AppText, Money, PressableScale, Skeleton } from '@/src/ui';
import { MaskDots } from '@/src/ui/MaskDots';
import { useAmountsHidden } from '@/src/features/privacy/useAmountsHidden';
import { FONT, uiFontSemiBold } from '@/src/lib/font';
import { formatMoneyCompact } from '@/src/lib/money';
import { t } from '@/src/lib/i18n';
import type { Locale } from '@/src/types';
import { heatAlpha, withAlpha, type MonthDetail, type WhereItem } from './compute';
import { fill, inlineAmount, monthName } from './labels';

export const C = {
  canvas: '#0B0F0E',
  surface: '#14191A',
  overlay: '#1C2322',
  ink: '#F4F7F5',
  ink2: '#A8B2AF',
  ink3: '#6B7672',
  accent: '#2BD98E',
  accentSoft: 'rgba(43,217,142,0.16)',
} as const;

/** Back button + colour dot + category name, with an optional trailing control. */
export function CategoryHeader({
  name,
  color,
  rtl,
  locale,
  onBack,
  trailing,
}: {
  name: string;
  color: string;
  rtl: boolean;
  locale: Locale;
  onBack: () => void;
  trailing?: React.ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: rtl ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 8,
        paddingTop: 6,
        paddingBottom: 16,
      }}
    >
      <Pressable
        onPress={onBack}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t('cv.back', locale)}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: C.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialCommunityIcons name={rtl ? 'chevron-right' : 'chevron-left'} size={26} color={C.ink} />
      </Pressable>
      <View
        style={{
          flex: 1,
          flexDirection: rtl ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
        <AppText
          weight="bold"
          numberOfLines={1}
          style={{ flexShrink: 1, fontSize: 20, color: C.ink, textAlign: rtl ? 'right' : 'left' }}
        >
          {name}
        </AppText>
      </View>
      {trailing}
    </View>
  );
}

/**
 * ‹ label › stepper. Laid out LTR in both languages (‹ = earlier, › = later),
 * the same deliberate choice as the dashboard's month navigator.
 */
export function Stepper({
  label,
  onPrev,
  onNext,
  canPrev,
  canNext,
  prevLabel,
  nextLabel,
  locale,
  minWidth = 52,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
  prevLabel: string;
  nextLabel: string;
  locale: Locale;
  minWidth?: number;
}) {
  const step = (fn: () => void) => {
    void Haptics.selectionAsync();
    fn();
  };
  const arrow = (glyph: string, enabled: boolean, onPress: () => void, a11y: string) => (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => step(onPress)}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: FONT.sora, fontSize: 18, color: enabled ? C.ink2 : C.overlay }}>{glyph}</Text>
    </PressableScale>
  );
  return (
    <View
      style={{
        direction: 'ltr',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.surface,
        borderRadius: 999,
      }}
    >
      {arrow('‹', canPrev, onPrev, prevLabel)}
      <Text
        style={{
          fontFamily: /\d/.test(label) && label.length <= 4 ? FONT.soraSb : uiFontSemiBold(locale),
          fontSize: 15,
          color: C.ink,
          minWidth,
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
      {arrow('›', canNext, onNext, nextLabel)}
    </View>
  );
}

/** A whole-number amount in Sora, masked when amounts are hidden. */
export function CompactAmount({ amount, size, color = C.ink }: { amount: number; size: number; color?: string }) {
  const hidden = useAmountsHidden();
  if (hidden) return <MaskDots size={size} color={color} count={3} />;
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      style={{
        fontFamily: FONT.soraSb,
        fontSize: size,
        color,
        fontVariant: ['tabular-nums', 'lining-nums'],
        writingDirection: 'ltr',
      }}
    >
      {formatMoneyCompact(amount, { sign: 'none' }).replace('E£ ', '')}
    </Text>
  );
}

/** One fact per line. */
export function Bullet({ children, rtl }: { children: React.ReactNode; rtl: boolean }) {
  return (
    <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: 10 }}>
      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: C.ink3, marginTop: 8 }} />
      <AppText style={{ flex: 1, fontSize: 14, lineHeight: 21, color: C.ink2, textAlign: rtl ? 'right' : 'left' }}>
        {children}
      </AppText>
    </View>
  );
}

export function SectionTitle({ children, rtl }: { children: React.ReactNode; rtl: boolean }) {
  return (
    <AppText
      weight="semibold"
      style={{ fontSize: 14, color: C.ink, textAlign: rtl ? 'right' : 'left', marginBottom: 10 }}
    >
      {children}
    </AppText>
  );
}

/** Horizontal "where it went" bars, filled in the category colour. */
export function WhereBars({
  items,
  color,
  rtl,
  locale,
}: {
  items: WhereItem[];
  color: string;
  rtl: boolean;
  locale: Locale;
}) {
  return (
    <View style={{ gap: 12 }}>
      {items.map((w, i) => (
        <View key={`${w.label ?? ''}-${i}`} style={{ gap: 6 }}>
          <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
            <AppText
              numberOfLines={1}
              style={{
                flex: 1,
                fontSize: 13.5,
                color: w.label ? C.ink : C.ink3,
                textAlign: rtl ? 'right' : 'left',
              }}
            >
              {w.label ?? t('cv.noNote', locale)}
            </AppText>
            <Money amount={w.total} tone="ink" sign="none" size={13} />
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: C.overlay, overflow: 'hidden' }}>
            <View
              style={{
                height: '100%',
                width: `${Math.max(3, Math.min(100, w.share * 100))}%`,
                borderRadius: 3,
                backgroundColor: color,
                alignSelf: rtl ? 'flex-end' : 'flex-start',
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** less ▢▢▢▢ more — the heat-map key. */
export function HeatLegend({ color, rtl, locale }: { color: string; rtl: boolean; locale: Locale }) {
  return (
    <View
      style={{
        flexDirection: rtl ? 'row-reverse' : 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 5,
        marginTop: 10,
      }}
    >
      <AppText style={{ fontSize: 11, color: C.ink3 }}>{t('cv.less', locale)}</AppText>
      {[0, 0.25, 0.5, 0.75, 1].map((s) => (
        <View
          key={s}
          style={{
            width: 12,
            height: 12,
            borderRadius: 3,
            backgroundColor: s === 0 ? C.overlay : withAlpha(color, heatAlpha(s)),
          }}
        />
      ))}
      <AppText style={{ fontSize: 11, color: C.ink3 }}>{t('cv.more', locale)}</AppText>
    </View>
  );
}

/** Placeholder while the category's history loads. */
export function CategorySkeleton() {
  return (
    <View style={{ gap: 14 }}>
      <Skeleton height={86} radius={20} />
      {[0, 1, 2, 3].map((r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
          <Skeleton width="31.5%" height={74} radius={14} />
          <Skeleton width="31.5%" height={74} radius={14} />
          <Skeleton width="31.5%" height={74} radius={14} />
        </View>
      ))}
      <Skeleton height={180} radius={20} />
    </View>
  );
}

// ---------------------------------------------------------------------------

function changeLine(detail: MonthDetail, locale: Locale, hidden: boolean): string | null {
  const month = monthName(detail.prevKey.month, locale);
  const c = detail.change;
  // The current month compares to the same number of days of the previous one.
  const sfx = detail.partialDays !== null ? 'SoFar' : '';
  const d = detail.partialDays ?? 0;
  switch (c.kind) {
    case 'none':
      return null;
    case 'new':
      return fill(t(`cv.changeNew${sfx}`, locale), { month, d });
    case 'same':
      return fill(t(`cv.changeSame${sfx}`, locale), { month, d });
    default:
      return fill(t(`${c.kind === 'more' ? 'cv.changeMore' : 'cv.changeLess'}${sfx}`, locale), {
        pct: c.pct,
        month,
        d,
        amount: inlineAmount(detail.prevTotal, hidden),
      });
  }
}

/** Shared by the year screen's month card and the day calendar's summary. */
export function MonthFacts({
  detail,
  locale,
  rtl,
  hidden,
  payments = true,
}: {
  detail: MonthDetail;
  locale: Locale;
  rtl: boolean;
  hidden: boolean;
  /** Include the "N payments, average X" line (Screen 2 shows it elsewhere). */
  payments?: boolean;
}) {
  const facts: string[] = [];
  const change = changeLine(detail, locale, hidden);
  if (change) facts.push(change);
  if (detail.budget) {
    facts.push(fill(t('cv.budgetUsed', locale), { pct: detail.budget.pct }));
    facts.push(
      // Same rule as the Budgets screen (§10): spend ≥ cap is "over". Exactly
      // at the cap reads "reached" — never "0 left".
      detail.budget.tone === 'over'
        ? detail.overBy > 0
          ? fill(t('cv.budgetOver', locale), { amount: inlineAmount(detail.overBy, hidden) })
          : t('cv.budgetReached', locale)
        : fill(t('cv.budgetLeft', locale), { amount: inlineAmount(detail.budget.remaining, hidden) }),
    );
  }
  if (payments && detail.count > 0) {
    facts.push(
      detail.count === 1
        ? fill(t('cv.paymentAvg', locale), { amount: inlineAmount(detail.avgPayment, hidden) })
        : fill(t('cv.paymentsAvg', locale), { n: detail.count, amount: inlineAmount(detail.avgPayment, hidden) }),
    );
  }
  if (detail.notCounted) {
    facts.push(fill(t('cv.in', locale), { amount: inlineAmount(detail.notCounted.in, hidden) }));
    if (detail.notCounted.gain !== null) {
      facts.push(fill(t('cv.profit', locale), { amount: inlineAmount(detail.notCounted.gain, hidden) }));
    }
  }
  if (facts.length === 0) return null;
  return (
    <View style={{ gap: 6 }}>
      {facts.map((f, i) => (
        <Bullet key={i} rtl={rtl}>
          {f}
        </Bullet>
      ))}
    </View>
  );
}
