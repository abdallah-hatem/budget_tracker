import { cycleRemainingLabel } from '../cycleStatus';
import type { BudgetCycle } from '../types';

const cycle: BudgetCycle = {
  start: '2026-08-01T00:00:00.000Z',
  end: '2026-08-08T00:00:00.000Z',
  elapsedFraction: 0.5,
};

describe('cycleRemainingLabel', () => {
  it('shows whole days remaining for a weekly cycle', () => {
    expect(cycleRemainingLabel(cycle, 'en', new Date('2026-08-05T12:00:00.000Z'))).toBe(
      '3d left',
    );
  });

  it('shows hours when less than one day remains', () => {
    expect(cycleRemainingLabel(cycle, 'en', new Date('2026-08-07T22:30:00.000Z'))).toBe(
      '2h left',
    );
  });

  it('localizes the remaining time in Arabic', () => {
    expect(cycleRemainingLabel(cycle, 'ar', new Date('2026-08-05T12:00:00.000Z'))).toBe(
      'متبقي 3 أيام',
    );
  });

  it('does not show negative time after the cycle ends', () => {
    expect(cycleRemainingLabel(cycle, 'en', new Date('2026-08-08T00:01:00.000Z'))).toBe(
      'Ends today',
    );
  });
});
