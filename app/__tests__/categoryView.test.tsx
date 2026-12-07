import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import CategoryYearScreen from '../category/[slug]/index';
import CategoryMonthScreen from '../category/[slug]/[month]';
import { monthParam } from '@/src/features/categoryView/compute';
import { monthName } from '@/src/features/categoryView/labels';
import type { Transaction } from '@/src/types';

const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockParams: Record<string, string> = { slug: 'food' };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

jest.mock('@/src/features/auth/SessionProvider', () => ({
  useSession: jest.fn(),
}));

jest.mock('@/src/features/categoryView/useCategoryHistory', () => ({
  useCategoryHistory: jest.fn(),
  useNow: () => new Date(),
}));

jest.mock('@/src/lib/supabase', () => ({
  supabase: { auth: { getUser: jest.fn().mockResolvedValue({ data: { user: null } }) } },
}));

import { useSession } from '@/src/features/auth/SessionProvider';
import { useCategoryHistory } from '@/src/features/categoryView/useCategoryHistory';

const mockSession = useSession as jest.Mock;
const mockHistory = useCategoryHistory as jest.Mock;

const now = new Date();
// Two rows on the 1st of this month (local noon) and one last month.
const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1, 12).toISOString();
const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 10, 12).toISOString();

function tx(id: string, occurred_at: string, amount: number, note: string | null): Transaction {
  return {
    id,
    user_id: 'u1',
    type: 'expense',
    amount,
    currency: 'EGP',
    category_slug: 'food',
    note,
    raw_text: null,
    source: 'text',
    status: 'confirmed',
    confidence: null,
    account_id: null,
    occurred_at,
    created_at: occurred_at,
  };
}

const rows = [tx('a', thisMonth, 300, 'Talabat'), tx('b', thisMonth, 100, 'talabat'), tx('c', lastMonth, 200, 'Bakery')];

function setLocale(locale: 'en' | 'ar') {
  mockSession.mockReturnValue({ profile: { id: 'u1', locale } });
}

beforeEach(() => {
  mockRouter.push.mockClear();
  setLocale('en');
  mockHistory.mockReturnValue({
    txns: rows,
    budget: {
      id: 'b',
      user_id: 'u1',
      scope: 'category',
      category_slug: 'food',
      period: 'monthly',
      amount: 1000,
      warn_pct: 80,
    },
    firstAt: lastMonth,
    loading: false,
    hasAny: true,
  });
});

describe('Category year screen', () => {
  beforeEach(() => {
    mockParams = { slug: 'food' };
  });

  it('shows the year total, the budget line and the current month card, and opens the month calendar', () => {
    render(<CategoryYearScreen />);
    expect(screen.getByText('Food & Drink')).toBeTruthy();
    expect(screen.getByText(`Spent in ${now.getFullYear()}`)).toBeTruthy();
    expect(screen.getByText('budget / month')).toBeTruthy();
    // This month: 2 payments (300 + 100), Talabat merged.
    expect(screen.getByText('Talabat')).toBeTruthy();
    expect(screen.getByText('40% of the budget used')).toBeTruthy();
    fireEvent.press(screen.getByText(`See ${monthName(now.getMonth(), 'en')}'s transactions`));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/category/[slug]/[month]',
      params: { slug: 'food', month: monthParam({ year: now.getFullYear(), month: now.getMonth() }) },
    });
  });

  it('shows the empty state for a category with no transactions', () => {
    mockHistory.mockReturnValue({ txns: [], budget: null, firstAt: null, loading: false, hasAny: false });
    render(<CategoryYearScreen />);
    expect(screen.getByText('Nothing here yet')).toBeTruthy();
  });

  it('renders in Arabic', () => {
    setLocale('ar');
    render(<CategoryYearScreen />);
    expect(screen.getByText('طعام وشراب')).toBeTruthy();
    expect(screen.getByText(`عرض معاملات ${monthName(now.getMonth(), 'ar')}`)).toBeTruthy();
  });
});

describe('Category year screen — loading', () => {
  it('shows skeletons (no empty state, no numbers) while the history loads', () => {
    mockParams = { slug: 'food' };
    mockHistory.mockReturnValue({ txns: [], budget: null, firstAt: null, loading: true, hasAny: false });
    render(<CategoryYearScreen />);
    expect(screen.queryByText('Nothing here yet')).toBeNull();
    expect(screen.queryByText(/Spent in/)).toBeNull();
  });
});

describe('Category month screen', () => {
  beforeEach(() => {
    mockParams = { slug: 'food', month: monthParam({ year: now.getFullYear(), month: now.getMonth() }) };
  });

  it('shows the month summary and lists a tapped day\'s transactions', () => {
    render(<CategoryMonthScreen />);
    expect(screen.getByText('2 payments')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(`1 ${monthName(now.getMonth(), 'en')}`));
    // The day card lists each row with its own note (not merged).
    expect(screen.getAllByText('Talabat').length).toBeGreaterThan(0);
    expect(screen.getByText('talabat')).toBeTruthy();
  });
});

describe('Category month screen — month bounds', () => {
  const cur = { year: now.getFullYear(), month: now.getMonth() };
  const nextKey = { year: cur.month === 11 ? cur.year + 1 : cur.year, month: (cur.month + 1) % 12 };
  const prevKey = { year: cur.month === 0 ? cur.year - 1 : cur.year, month: (cur.month + 11) % 12 };

  it('a month that has not started yet shows the current month instead', () => {
    mockParams = { slug: 'food', month: monthParam(nextKey) };
    render(<CategoryMonthScreen />);
    expect(screen.getByText(`${monthName(cur.month, 'en')} ${cur.year}`)).toBeTruthy();
  });

  it('‹ stops at the month of the first transaction', () => {
    mockParams = { slug: 'food', month: monthParam(prevKey) };
    render(<CategoryMonthScreen />);
    expect(screen.getByText(`${monthName(prevKey.month, 'en')} ${prevKey.year}`)).toBeTruthy();
    expect(screen.getByLabelText('Previous month')).toBeDisabled();
    expect(screen.getByLabelText('Next month')).not.toBeDisabled();
  });

  it('spend exactly at the budget reads "Budget reached" — never "0 left"', () => {
    mockParams = { slug: 'food', month: monthParam(cur) };
    mockHistory.mockReturnValue({
      txns: [tx('x', thisMonth, 1000, 'Rent-ish')],
      budget: { id: 'b', user_id: 'u1', scope: 'category', category_slug: 'food', period: 'monthly', amount: 1000, warn_pct: 80 },
      firstAt: thisMonth,
      loading: false,
      hasAny: true,
    });
    render(<CategoryMonthScreen />);
    expect(screen.getByText('Budget reached')).toBeTruthy();
    expect(screen.queryByText(/0 left/)).toBeNull();
  });
});
