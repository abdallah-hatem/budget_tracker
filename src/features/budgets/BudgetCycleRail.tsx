import React from 'react';
import { Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { FONT } from '@/src/lib/font';
import type { Locale } from '@/src/types';
import { cycleMarkerFraction, cycleRemainingLabel } from './cycleStatus';
import type { BudgetCycle } from './types';

const OVERLAY = '#1C2322';
const INK2 = '#A8B2AF';
const INK3 = '#6B7672';
const INK = '#F4F7F5';

interface BudgetCycleRailProps {
  cycle: BudgetCycle;
  spendPct: number;
  spendColor: string;
  locale: Locale;
  rtl: boolean;
  now?: Date;
  testID?: string;
}

/**
 * One compact rail for two related readings: spend is the fill, and the thin
 * marker shows how far through the active week/month the user is. The clock
 * caption gives the remaining time without adding a second competing bar.
 */
export function BudgetCycleRail({
  cycle,
  spendPct,
  spendColor,
  locale,
  rtl,
  now,
  testID = 'budget-cycle-rail',
}: BudgetCycleRailProps) {
  const elapsed = cycleMarkerFraction(cycle);
  const remaining = cycleRemainingLabel(cycle, locale, now);
  return (
    <View testID={testID} accessibilityLabel={remaining}>
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: OVERLAY,
          overflow: 'visible',
          position: 'relative',
        }}
      >
        <View
          style={{
            height: '100%',
            width: `${Math.min(100, Math.max(0, spendPct))}%`,
            backgroundColor: spendColor,
            borderRadius: 4,
            alignSelf: rtl ? 'flex-end' : 'flex-start',
            overflow: 'hidden',
          }}
        />
        <View
          testID={`${testID}-time-marker`}
          accessibilityLabel={locale === 'ar' ? 'الوقت الحالي' : 'Current time'}
          style={{
            position: 'absolute',
            top: -3,
            bottom: -3,
            width: 3,
            borderRadius: 2,
            backgroundColor: INK,
            marginLeft: -1.5,
            left: rtl ? undefined : `${elapsed * 100}%`,
            right: rtl ? `${elapsed * 100}%` : undefined,
          }}
        />
      </View>
      <View
        style={{
          flexDirection: rtl ? 'row-reverse' : 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginTop: 6,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
          <MaterialCommunityIcons name="clock-outline" size={13} color={INK3} />
          <Text style={{ fontFamily: FONT.jakartaMd, fontSize: 11.5, color: INK2 }} numberOfLines={1}>
            {remaining}
          </Text>
        </View>
        <Text style={{ fontFamily: FONT.jakartaMd, fontSize: 10.5, color: INK3 }} numberOfLines={1}>
          {locale === 'ar' ? 'الآن' : 'now'}
        </Text>
      </View>
    </View>
  );
}
