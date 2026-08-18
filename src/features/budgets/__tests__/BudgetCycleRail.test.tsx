import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { BudgetCycleRail } from '../BudgetCycleRail';
import type { BudgetCycle } from '../types';

const cycle: BudgetCycle = {
  start: '2026-08-01T00:00:00.000Z',
  end: '2026-08-08T00:00:00.000Z',
  elapsedFraction: 0.5,
};

describe('BudgetCycleRail', () => {
  it('uses one spend rail with a now marker and remaining-time label', () => {
    render(
      <BudgetCycleRail
        cycle={cycle}
        spendPct={30}
        spendColor="#2BD98E"
        locale="en"
        rtl={false}
        now={new Date('2026-08-05T12:00:00.000Z')}
        testID="budget-cycle-rail"
      />,
    );

    expect(screen.getByTestId('budget-cycle-rail')).toBeTruthy();
    expect(screen.getByTestId('budget-cycle-rail-time-marker')).toBeTruthy();
    expect(screen.getByText('3d left')).toBeTruthy();
  });
});
