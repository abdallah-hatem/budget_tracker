import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Screen, Card, AppText, Money, EmptyState, Skeleton } from '@/src/ui';
import { useSession } from '@/src/features/auth/SessionProvider';
import { MonthStartProvider, useMonthStart } from '@/src/features/dashboard/MonthStartProvider';
import { currentMonthKey, addMonth, type MonthKey } from '@/src/features/dashboard/monthRange';
import { useCategoriesVersion } from '@/src/features/categories/useCategoriesVersion';
import { useAmountsHidden } from '@/src/features/privacy/useAmountsHidden';
import { categoryBySlug } from '@/src/lib/categories';
import { categoryStyle } from '@/src/lib/categoryStyle';
import { categoryLabel } from '@/src/features/transactions/display';
import { t, isRTL } from '@/src/lib/i18n';
import type { Locale } from '@/src/types';
import {
  categoryMode,
  computeMonthDays,
  computeMonthDetail,
  computeYearView,
  mainType,
  heatAlpha,
  parseMonthParam,
  withAlpha,
  type CategoryInfo,
  type DayCell,
  type MonthDays,
} from '@/src/features/categoryView/compute';
import { useCategoryHistory, useNow } from '@/src/features/categoryView/useCategoryHistory';
import { fill, inlineAmount, monthName, weekdayHeaders } from '@/src/features/categoryView/labels';
import {
  Bullet,
  C,
  CategoryHeader,
  CompactAmount,
  MonthFacts,
  SectionTitle,
  Stepper,
  WhereBars,
} from '@/src/features/categoryView/parts';

export default function CategoryMonthScreen() {
  return (
    <MonthStartProvider>
      <CategoryMonthContent />
    </MonthStartProvider>
  );
}

const cmp = (a: MonthKey, b: MonthKey) => (a.year - b.year) * 12 + (a.month - b.month);

function CategoryMonthContent() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug: string; month: string }>();
  const slug = String(params.slug ?? '');
  const { profile } = useSession();
  const locale: Locale = profile?.locale ?? 'en';
  const rtl = isRTL(locale);
  // Nothing is chosen or fetched until the stored start-of-month day is read.
  const { startDay, ready } = useMonthStart();
  const hidden = useAmountsHidden();
  const now = useNow();

  const categoriesVersion = useCategoriesVersion();
  const category: CategoryInfo = useMemo(
    () => categoryBySlug(slug) ?? { slug, kind: 'expense' },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug, categoriesVersion],
  );
  const color = categoryStyle(slug).color;
  const name = categoryLabel(slug, locale);
  const mode = categoryMode(category);

  // The month asked for (route param, then ‹ ›); clamped below on every
  // render so a later start day / new "now" can't show a month that hasn't started.
  const [requested, setRequested] = useState<MonthKey | null>(() => parseMonthParam(params.month));
  const nowKey = currentMonthKey(now, startDay);
  const upper = requested && cmp(requested, nowKey) <= 0 ? requested : nowKey;

  const history = useCategoryHistory({
    slug,
    year: upper.year,
    startDay,
    ready,
    flagged: mode === 'notCounted',
    mainType: mainType(mode),
  });
  const { txns, budget, firstAt } = history;

  const firstKey: MonthKey | null = useMemo(() => {
    if (firstAt !== undefined) return firstAt ? currentMonthKey(new Date(firstAt), startDay) : null;
    return computeYearView({ txns, category, year: nowKey.year, startDay, now }).firstKey;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstAt, txns, category, startDay, now]);
  const key = firstKey && cmp(upper, firstKey) < 0 ? firstKey : upper;

  const [pickedDay, setPickedDay] = useState<string | null>(null);

  const days = useMemo(
    () => computeMonthDays({ txns, category, key, startDay, now }),
    [txns, category, key, startDay, now],
  );
  const detail = useMemo(
    () => computeMonthDetail({ txns, category, key, startDay, budget, now }),
    [txns, category, key, startDay, budget, now],
  );
  const selectedKey = pickedDay && days.days.some((d) => d.dateKey === pickedDay) ? pickedDay : days.defaultDay;
  const selected = days.days.find((d) => d.dateKey === selectedKey) ?? null;

  const goMonth = (delta: number) => {
    setRequested(addMonth(key, delta));
    setPickedDay(null);
  };

  const hasAny = history.hasAny;
  const showSkeleton = history.loading;
  const canPrev = firstKey !== null && cmp(key, firstKey) > 0;
  const label = `${monthName(key.month, locale)} ${key.year}`;

  return (
    <Screen scroll padded>
      <CategoryHeader name={name} color={color} rtl={rtl} locale={locale} onBack={() => router.back()} />
      <View style={{ alignItems: 'center', marginBottom: 16 }}>
        <Stepper
          label={label}
          onPrev={() => goMonth(-1)}
          onNext={() => goMonth(1)}
          canPrev={canPrev}
          canNext={cmp(key, nowKey) < 0}
          prevLabel={t('prev_month', locale)}
          nextLabel={t('next_month', locale)}
          locale={locale}
          minWidth={130}
        />
      </View>

      {showSkeleton ? (
        <View style={{ gap: 14 }}>
          <Skeleton height={96} radius={20} />
          <Skeleton height={300} radius={20} />
        </View>
      ) : !hasAny ? (
        <View style={{ paddingTop: 60 }}>
          <EmptyState emoji="🗓️" title={t('cv.emptyTitle', locale)} subtitle={t('cv.emptyBody', locale)} />
        </View>
      ) : (
        <>
          {/* Month summary */}
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
                <Money amount={days.total} tone="ink" sign="none" size={26} numberOfLines={1} adjustsFontSizeToFit />
              </View>
            </View>
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 14, flexWrap: 'wrap' }}>
              <AppText style={{ fontSize: 13, color: C.ink2 }}>
                {days.count === 1 ? t('cv.payment', locale) : fill(t('cv.payments', locale), { n: days.count })}
              </AppText>
              <AppText style={{ fontSize: 13, color: C.ink2 }}>
                {fill(t('cv.daysOf', locale), { d: days.activeDays, m: days.dayCount })}
              </AppText>
            </View>
            <MonthFacts detail={detail} locale={locale} rtl={rtl} hidden={hidden} payments={false} />
          </Card>

          {/* Day calendar */}
          <Card style={{ marginTop: 14 }}>
            <DayGrid
              days={days}
              color={color}
              selected={selectedKey}
              onSelect={(k) => {
                void Haptics.selectionAsync();
                setPickedDay(k);
              }}
              locale={locale}
              rtl={rtl}
            />
          </Card>

          {/* Selected day */}
          {selected && selected.status !== 'future' && (
            <DayCard day={selected} locale={locale} rtl={rtl} />
          )}

          {days.where.length > 0 && (
            <Card style={{ marginTop: 14 }}>
              <SectionTitle rtl={rtl}>
                {t(categoryMode(category) === 'income' ? 'cv.whereFrom' : 'cv.whereWent', locale)}
              </SectionTitle>
              <WhereBars items={days.where} color={color} rtl={rtl} locale={locale} />
            </Card>
          )}

          <Habits days={days} locale={locale} rtl={rtl} hidden={hidden} />
        </>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------------------

function DayGrid({
  days,
  color,
  selected,
  onSelect,
  locale,
  rtl,
}: {
  days: MonthDays;
  color: string;
  selected: string;
  onSelect: (k: string) => void;
  locale: Locale;
  rtl: boolean;
}) {
  const cells: (DayCell | null)[] = [...Array<null>(days.leadingBlanks).fill(null), ...days.days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (DayCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const dir = rtl ? 'row-reverse' : 'row';

  return (
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: dir, gap: 5 }}>
        {weekdayHeaders(locale).map((w, i) => (
          <AppText key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: C.ink3 }}>
            {w}
          </AppText>
        ))}
      </View>
      {weeks.map((week, wi) => (
        <View key={wi} style={{ flexDirection: dir, gap: 5 }}>
          {week.map((d, di) =>
            d ? (
              <DayCellView
                key={d.dateKey}
                cell={d}
                color={color}
                selected={d.dateKey === selected}
                onPress={() => onSelect(d.dateKey)}
                locale={locale}
              />
            ) : (
              <View key={`b${di}`} style={{ flex: 1 }} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

function DayCellView({
  cell,
  color,
  selected,
  onPress,
  locale,
}: {
  cell: DayCell;
  color: string;
  selected: boolean;
  onPress: () => void;
  locale: Locale;
}) {
  const future = cell.status === 'future';
  const alpha = heatAlpha(cell.intensity);
  return (
    <Pressable
      onPress={onPress}
      disabled={future}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: future }}
      accessibilityLabel={`${cell.day} ${monthName(cell.month, locale)}`}
      style={{
        flex: 1,
        minHeight: 48,
        borderRadius: 10,
        backgroundColor: alpha > 0 ? withAlpha(color, alpha) : C.overlay,
        borderWidth: 2,
        borderColor: selected ? C.ink : 'transparent',
        opacity: future ? 0.35 : 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 2,
        gap: 1,
      }}
    >
      <AppText
        weight={cell.status === 'current' ? 'bold' : 'regular'}
        style={{ fontSize: 11, color: cell.intensity > 0.6 ? C.ink : C.ink2 }}
      >
        {cell.day}
      </AppText>
      {cell.total > 0 ? <CompactAmount amount={cell.total} size={10} color={C.ink} /> : null}
    </Pressable>
  );
}

function DayCard({ day, locale, rtl }: { day: DayCell; locale: Locale; rtl: boolean }) {
  const align = rtl ? 'right' : 'left';
  return (
    <Card style={{ marginTop: 14, gap: 10 }}>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
        <AppText weight="semibold" style={{ flex: 1, fontSize: 15, color: C.ink, textAlign: align }}>
          {day.day} {monthName(day.month, locale)}
        </AppText>
        <Money amount={day.total} tone="ink" sign="none" size={16} />
      </View>
      {day.txns.length === 0 ? (
        <AppText style={{ fontSize: 13.5, color: C.ink3, textAlign: align }}>{t('cv.nothingDay', locale)}</AppText>
      ) : (
        day.txns.map((tx) => (
          <View
            key={tx.id}
            style={{
              flexDirection: rtl ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: 10,
              paddingVertical: 4,
              borderTopWidth: 1,
              borderTopColor: C.overlay,
              paddingTop: 8,
            }}
          >
            <AppText
              numberOfLines={1}
              style={{ flex: 1, fontSize: 14, color: tx.note?.trim() ? C.ink2 : C.ink3, textAlign: align }}
            >
              {tx.note?.trim() || t('cv.noNote', locale)}
            </AppText>
            <Money amount={tx.amount} tone="ink" sign="none" size={14} />
          </View>
        ))
      )}
    </Card>
  );
}

function Habits({
  days,
  locale,
  rtl,
  hidden,
}: {
  days: MonthDays;
  locale: Locale;
  rtl: boolean;
  hidden: boolean;
}) {
  const facts: string[] = [];
  if (days.biggestDay) {
    facts.push(
      fill(t('cv.biggestDay', locale), {
        date: `${days.biggestDay.day} ${monthName(days.biggestDay.month, locale)}`,
        amount: inlineAmount(days.biggestDay.total, hidden),
      }),
    );
  }
  if (days.count > 0) facts.push(fill(t('cv.zeroDays', locale), { n: days.zeroDays }));
  if (days.count > 0) facts.push(fill(t('cv.avgPayment', locale), { amount: inlineAmount(days.avgPayment, hidden) }));
  if (facts.length === 0) return null;
  return (
    <Card style={{ marginTop: 14 }}>
      <SectionTitle rtl={rtl}>{t('cv.habits', locale)}</SectionTitle>
      <View style={{ gap: 6 }}>
        {facts.map((f, i) => (
          <Bullet key={i} rtl={rtl}>
            {f}
          </Bullet>
        ))}
      </View>
    </Card>
  );
}
