/**
 * Category editor: the "Count profit as income" switch only shows while
 * "Don't count in totals" is on, and its value is saved as `count_gain`.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import type { Category } from '../../../types';

jest.mock('../api', () => ({
  createCustomCategory: jest.fn().mockResolvedValue(undefined),
  updateCustomCategory: jest.fn().mockResolvedValue(undefined),
  deleteCustomCategory: jest.fn().mockResolvedValue(undefined),
}));

const mockCustom: { list: Category[] } = { list: [] };
jest.mock('../CategoriesProvider', () => ({
  useCustomCategories: () => ({ custom: mockCustom.list, loading: false, refresh: jest.fn().mockResolvedValue(undefined) }),
}));

jest.mock('../hiddenCategories', () => ({
  useHiddenCategories: () => new Set<string>(),
  setCategoryHidden: jest.fn(),
}));

import { CategoriesSection } from '../CategoriesSection';
import { createCustomCategory, updateCustomCategory } from '../api';

const mockCreate = createCustomCategory as jest.Mock;
const mockUpdate = updateCustomCategory as jest.Mock;

function gameya(over: Partial<Category> = {}): Category {
  return {
    slug: 'c_gameya', name_en: 'Gameya', name_ar: 'Gameya', kind: 'expense', icon: 'cash',
    color: '#123456', sort_order: 1000, user_id: 'u1', exclude_from_totals: true, count_gain: false,
    ...over,
  };
}

function open(locale: 'en' | 'ar' = 'en') {
  render(<CategoriesSection locale={locale} />);
  fireEvent.press(screen.getByTestId('section-categories'));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCustom.list = [];
});

describe('Count profit as income switch', () => {
  it('is hidden until "Don\'t count in totals" is on, defaults on, and saves count_gain = false', async () => {
    open();
    fireEvent.press(screen.getByTestId('cat-add'));
    expect(screen.queryByTestId('cat-count-gain')).toBeNull();

    fireEvent(screen.getByTestId('cat-exclude-from-totals'), 'valueChange', true);
    const sw = screen.getByTestId('cat-count-gain');
    expect(sw.props.value).toBe(true);
    expect(screen.getByText('Count profit as income')).toBeTruthy();
    expect(
      screen.getByText('Turn off for savings circles (gameya) and money you only get back, never profit.'),
    ).toBeTruthy();

    fireEvent(sw, 'valueChange', false);
    fireEvent.changeText(screen.getByTestId('cat-name'), 'Gameya');
    fireEvent.press(screen.getByTestId('cat-save'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][0]).toMatchObject({ exclude_from_totals: true, count_gain: false });
  });

  it('hides again when "Don\'t count in totals" is turned off, and then saves count_gain = true', async () => {
    open();
    fireEvent.press(screen.getByTestId('cat-add'));
    fireEvent(screen.getByTestId('cat-exclude-from-totals'), 'valueChange', true);
    fireEvent(screen.getByTestId('cat-count-gain'), 'valueChange', false);
    fireEvent(screen.getByTestId('cat-exclude-from-totals'), 'valueChange', false);
    expect(screen.queryByTestId('cat-count-gain')).toBeNull();

    fireEvent.changeText(screen.getByTestId('cat-name'), 'Food out');
    fireEvent.press(screen.getByTestId('cat-save'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][0]).toMatchObject({ exclude_from_totals: false, count_gain: true });
  });

  it('editing loads the saved value and saves the change', async () => {
    mockCustom.list = [gameya()];
    open();
    fireEvent.press(screen.getByTestId('cat-edit-c_gameya'));
    const sw = screen.getByTestId('cat-count-gain');
    expect(sw.props.value).toBe(false);
    fireEvent(sw, 'valueChange', true);
    fireEvent.press(screen.getByTestId('cat-save'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenCalledWith('c_gameya', expect.objectContaining({ count_gain: true }));
  });

  it('an existing flagged category without the column loaded counts gain (default on)', () => {
    const legacy = gameya();
    delete legacy.count_gain;
    mockCustom.list = [legacy];
    open();
    fireEvent.press(screen.getByTestId('cat-edit-c_gameya'));
    expect(screen.getByTestId('cat-count-gain').props.value).toBe(true);
  });

  it('Arabic label', () => {
    mockCustom.list = [gameya()];
    open('ar');
    fireEvent.press(screen.getByTestId('cat-edit-c_gameya'));
    expect(screen.getByText('احتساب الربح كدخل')).toBeTruthy();
  });
});
