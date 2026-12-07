import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Screen, Card, AppText, Money, EmptyState, PressableScale } from '@/src/ui';
import { useSession } from '@/src/features/auth/SessionProvider';
import { MonthStartProvider, useMonthStart } from '@/src/features/dashboard/MonthStartProvider';
import { useCategoriesVersion } from '@/src/features/categories/useCategoriesVersion';
import { useAmountsHidden } from '@/src/features/privacy/useAmountsHidden';
import { categoryBySlug } from '@/src/lib/categories';
import { categoryStyle } from '@/src/lib/categoryStyle';
import { categoryLabel } from '@/src/features/transactions/display';
import { t, isRTL } from '@/src/lib/i18n';
import { uiFontSemiBold } from '@/src/lib/font';
import type { Locale } from '@/src/types';
import {
  categoryMode,
  computeMonthDetail,
  computeYearView,
  mainType,
  heatAlpha,
  monthParam,
  withAlpha,
  type CategoryInfo,
  type CategoryMode,
  type MonthDetail,
  type MonthTile,
  type YearView,
} from '@/src/features/categoryView/compute';
import { useCategoryHistory, useNow } from '@/src/features/categoryView/useCategoryHistory';
import { currentMonthKey } from '@/src/features/dashboard/monthRange';
import { fill, inlineAmount, monthName } from '@/src/features/categoryView/labels';
import {
  Bullet,
  C,
  CategoryHeader,
  CategorySkeleton,
  CompactAmount,
  HeatLegend,
  MonthFacts,
  SectionTitle,
  Stepper,
  WhereBars,
} from '@/src/features/categoryView/parts';

export default function CategoryYearScreen() {
  // Root-stack route: mount the month-start provider locally (as Statistics).
  return (
    <MonthStartProvider>
      <CategoryYearContent />
    </MonthStartProvider>
  );
}

function CategoryYearContent() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug: string; year?: string }>();
  const slug = String(params.slug ?? '');
  const { profile } = useSession();
  const locale: Locale = profile?.locale ?? 'en';
  const rtl = isRTL(locale);
  // Nothing is chosen or fetched until the stored start-of-month day is read
  // (the provider starts at day 1 and would otherwise pick the wrong month).
  const { startDay, ready } = useMonthStart();
  const hidden = useAmountsHidden();
  const now = useNow();

  // Custom categories load asynchronously — re-derive name/colour/flags then.
  const categoriesVersion = useCategoriesVersion();
  const category: CategoryInfo = useMemo(
    () => categoryBySlug(slug) ?? { slug, kind: 'expense' },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug, categoriesVersion],
  );
  const color = categoryStyle(slug).color;
  const name = categoryLabel(slug, locale);
  const mode = categoryMode(category);

  const [year, setYear] = useState<number | null>(() => {
    const y = Number(params.year);
    return Number.isInteger(y) && y > 1900 ? y : null;
  });
  // Selected month, remembered per year.
  const [picked, setPicked] = useState<{ year: number; month: number } | null>(null);

  // Re-derived every render, so a new "now" (app foreground) re-clamps.
  const nowKey = currentMonthKey(now, startDay);
  const maxYear = nowKey.year;
  const requestedYear = Math.min(maxYear, year ?? maxYear);

  const history = useCategoryHistory({
    slug,
    year: requestedYear,
    startDay,
    ready,
    flagged: mode === 'notCounted',
    mainType: mainType(mode),
  });
  const { txns, budget, firstAt } = history;

  const firstYear = useMemo(() => {
    if (firstAt !== undefined) return firstAt ? currentMonthKey(new Date(firstAt), startDay).year : null;
    return computeYearView({ txns, category, year: maxYear, startDay, now }).firstKey?.year ?? null;
  }, [firstAt, txns, category, maxYear, startDay, now]);
  const minYear = Math.min(firstYear ?? maxYear, maxYear);
  const shownYear = Math.max(minYear, requestedYear);

  const view = useMemo(
    () => computeYearView({ txns, category, year: shownYear, startDay, now, budget, firstAt }),
    [txns, category, shownYear, startDay, now, budget, firstAt],
  );
  const selectedMonth =
    picked && picked.year === shownYear && view.months[picked.month].status !== 'future'
      ? picked.month
      : view.defaultMonth;
  const detail = useMemo(
    () =>
      computeMonthDetail({
        txns,
        category,
        key: { year: shownYear, month: selectedMonth },
        startDay,
        budget,
        now,
      }),
    [txns, category, shownYear, selectedMonth, startDay, budget, now],
  );

  const yearLabelKey = view.mode === 'income' ? 'cv.receivedIn' : view.mode === 'notCounted' ? 'cv.outIn' : 'cv.spentIn';
  const hasAny = history.hasAny;
  const showSkeleton = history.loading;

  const openMonth = (month: number) => {
    router.push({
      pathname: '/category/[slug]/[month]',
      params: { slug, month: monthParam({ year: shownYear, month }) },
    });
  };

  return (
    <Screen scroll padded>
      <CategoryHeader
        name={name}
        color={color}
        rtl={rtl}
        locale={locale}
        onBack={() => router.back()}
        trailing={
          <Stepper
            label={String(shownYear)}
            onPrev={() => setYear(shownYear - 1)}
            onNext={() => setYear(shownYear + 1)}
            canPrev={shownYear > minYear}
            canNext={shownYear < maxYear}
            prevLabel={t('cv.prevYear', locale)}
            nextLabel={t('cv.nextYear', locale)}
            locale={locale}
          />
        }
      />

      {showSkeleton ? (
        <CategorySkeleton />
      ) : !hasAny ? (
        <View style={{ paddingTop: 60 }}>
          <EmptyState emoji="🗓️" title={t('cv.emptyTitle', locale)} subtitle={t('cv.emptyBody', locale)} />
        </View>
      ) : (
        <>
          <YearSummary view={view} labelKey={yearLabelKey} locale={locale} rtl={rtl} />

          <MonthGrid
            view={view}
            color={color}
            selected={selectedMonth}
            onSelect={(m) => {
              void Haptics.selectionAsync();
              setPicked({ year: shownYear, month: m });
            }}
            locale={locale}
            rtl={rtl}
          />
          <HeatLegend color={color} rtl={rtl} locale={locale} />

          <MonthCard
            detail={detail}
            mode={view.mode}
            tile={view.months[selectedMonth]}
            color={color}
            locale={locale}
            rtl={rtl}
            hidden={hidden}
            onOpen={() => openMonth(selectedMonth)}
          />

          <YearBullets view={view} locale={locale} rtl={rtl} hidden={hidden} />
        </>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------------------

function YearSummary({
  view,
  labelKey,
  locale,
  rtl,
}: {
  view: YearView;
  labelKey: string;
  locale: Locale;
  rtl: boolean;
}) {
  const end = rtl ? 'flex-start' : 'flex-end';
  return (
    <Card style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 12, marginBottom: 14 }}>
      <View style={{ flex: 1, gap: 6, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
        <AppText style={{ fontSize: 12.5, color: C.ink3 }}>{fill(t(labelKey, locale), { year: view.year })}</AppText>
        <Money amount={view.total} tone="ink" sign="none" size={26} numberOfLines={1} adjustsFontSizeToFit />
      </View>
      <View style={{ gap: 8, alignItems: end }}>
        {view.avgPerMonth !== null && (
          <View style={{ alignItems: end, gap: 2 }}>
            <AppText style={{ fontSize: 11.5, color: C.ink3 }}>{t('cv.avgMonth', locale)}</AppText>
            <Money amount={view.avgPerMonth} tone="ink2" sign="none" size={14} />
          </View>
        )}
        {view.budgetAmount !== null && view.budgetMonths > 0 && (
          <View style={{ alignItems: end, gap: 2 }}>
            <AppText style={{ fontSize: 11.5, color: C.ink3 }}>{t('cv.budgetMonth', locale)}</AppText>
            <Money amount={view.budgetAmount} tone="ink2" sign="none" size={14} />
          </View>
        )}
      </View>
    </Card>
  );
}

function MonthGrid({
  view,
  color,
  selected,
  onSelect,
  locale,
  rtl,
}: {
  view: YearView;
  color: string;
  selected: number;
  onSelect: (m: number) => void;
  locale: Locale;
  rtl: boolean;
}) {
  const rows = [0, 1, 2, 3].map((r) => view.months.slice(r * 3, r * 3 + 3));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 8 }}>
          {row.map((tile) => (
            <MonthTileView
              key={tile.key.month}
              tile={tile}
              color={color}
              selected={tile.key.month === selected}
              onPress={() => onSelect(tile.key.month)}
              locale={locale}
              rtl={rtl}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function MonthTileView({
  tile,
  color,
  selected,
  onPress,
  locale,
  rtl,
}: {
  tile: MonthTile;
  color: string;
  selected: boolean;
  onPress: () => void;
  locale: Locale;
  rtl: boolean;
}) {
  const future = tile.status === 'future';
  const alpha = heatAlpha(tile.intensity);
  let note: string | null = null;
  if (tile.status === 'current') note = t('cv.soFar', locale);
  else if (tile.budget) note = fill(t('cv.ofBudget', locale), { pct: tile.budget.pct });
  else if (tile.count > 0)
    note = tile.count === 1 ? t('cv.payment', locale) : fill(t('cv.payments', locale), { n: tile.count });
  const align = rtl ? 'right' : 'left';

  return (
    <Pressable
      onPress={onPress}
      disabled={future}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: future }}
      accessibilityLabel={`${monthName(tile.key.month, locale)} ${tile.key.year}`}
      style={{
        flex: 1,
        minHeight: 76,
        borderRadius: 14,
        backgroundColor: C.surface,
        borderWidth: 2,
        borderColor: selected ? C.ink : 'transparent',
        overflow: 'hidden',
        opacity: future ? 0.4 : 1,
      }}
    >
      {alpha > 0 && (
        <View
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: withAlpha(color, alpha) }}
        />
      )}
      <View style={{ padding: 9, gap: 3, alignItems: rtl ? 'flex-end' : 'flex-start' }}>
        <AppText style={{ fontSize: 12, color: tile.intensity > 0.6 ? C.ink : C.ink2, textAlign: align }}>
          {monthName(tile.key.month, locale, true)}
        </AppText>
        {future ? (
          <AppText style={{ fontSize: 15, color: C.ink3 }}>—</AppText>
        ) : (
          <CompactAmount amount={tile.total} size={15} color={tile.total > 0 ? C.ink : C.ink3} />
        )}
        {note && !future ? (
          <AppText
            numberOfLines={1}
            style={{ fontSize: 10.5, color: tile.intensity > 0.6 ? C.ink : C.ink2, textAlign: align }}
          >
            {note}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

function MonthCard({
  detail,
  mode,
  tile,
  color,
  locale,
  rtl,
  hidden,
  onOpen,
}: {
  detail: MonthDetail;
  mode: CategoryMode;
  tile: MonthTile;
  color: string;
  locale: Locale;
  rtl: boolean;
  hidden: boolean;
  onOpen: () => void;
}) {
  const month = monthName(detail.key.month, locale);
  return (
    <Card style={{ marginTop: 16, gap: 14 }}>
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
        <AppText
          weight="semibold"
          style={{ flex: 1, fontSize: 16, color: C.ink, textAlign: rtl ? 'right' : 'left' }}
        >
          {month} {detail.key.year}
          {tile.status === 'current' ? (
            <AppText style={{ fontSize: 12.5, color: C.ink3 }}>{`  ${t('cv.soFar', locale)}`}</AppText>
          ) : null}
        </AppText>
        <Money amount={detail.total} tone="ink" sign="none" size={18} />
      </View>

      {detail.total === 0 && detail.count === 0 && !detail.notCounted ? (
        <AppText style={{ fontSize: 14, color: C.ink3, textAlign: rtl ? 'right' : 'left' }}>
          {t('cv.emptyMonth', locale)}
        </AppText>
      ) : null}

      <MonthFacts detail={detail} locale={locale} rtl={rtl} hidden={hidden} />

      {detail.where.length > 0 && (
        <View>
          <SectionTitle rtl={rtl}>{t(mode === 'income' ? 'cv.whereFrom' : 'cv.whereWent', locale)}</SectionTitle>
          <WhereBars items={detail.where} color={color} rtl={rtl} locale={locale} />
        </View>
      )}

      <PressableScale
        onPress={onOpen}
        accessibilityRole="button"
        style={{
          minHeight: 46,
          borderRadius: 14,
          backgroundColor: C.accentSoft,
          flexDirection: rtl ? 'row-reverse' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          paddingHorizontal: 14,
        }}
      >
        <AppText style={{ fontFamily: uiFontSemiBold(locale), fontSize: 14, color: C.accent }}>
          {fill(t('cv.seeMonth', locale), { month })}
        </AppText>
        <MaterialCommunityIcons name={rtl ? 'chevron-left' : 'chevron-right'} size={18} color={C.accent} />
      </PressableScale>
    </Card>
  );
}

function YearBullets({
  view,
  locale,
  rtl,
  hidden,
}: {
  view: YearView;
  locale: Locale;
  rtl: boolean;
  hidden: boolean;
}) {
  const facts: string[] = [];
  if (view.highest) {
    facts.push(
      fill(t('cv.highest', locale), {
        month: monthName(view.highest.key.month, locale),
        amount: inlineAmount(view.highest.total, hidden),
      }),
    );
  }
  if (view.lowest && view.completeMonths > 1) {
    facts.push(
      fill(t('cv.lowest', locale), {
        month: monthName(view.lowest.key.month, locale),
        amount: inlineAmount(view.lowest.total, hidden),
      }),
    );
  }
  if (view.overBudgetMonths !== null && view.budgetMonths > 0) {
    // Only the months the budget existed in (from its creation month on).
    facts.push(fill(t('cv.overMonths', locale), { n: view.overBudgetMonths, m: view.budgetMonths }));
  }
  return (
    <Card style={{ marginTop: 16 }}>
      <SectionTitle rtl={rtl}>{t('cv.yourYear', locale)}</SectionTitle>
      {facts.length === 0 ? (
        <AppText style={{ fontSize: 14, color: C.ink3, textAlign: rtl ? 'right' : 'left' }}>
          {fill(t('cv.emptyYear', locale), { year: view.year })}
        </AppText>
      ) : (
        <View style={{ gap: 6 }}>
          {facts.map((f, i) => (
            <Bullet key={i} rtl={rtl}>
              {f}
            </Bullet>
          ))}
        </View>
      )}
    </Card>
  );
}
