import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getIncludeNotCounted,
  setIncludeNotCounted,
  resetIncludeNotCountedCache,
} from '../includeNotCounted';

describe('dashboard "Include not-counted" preference', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetIncludeNotCountedCache();
  });

  it('defaults to OFF (the "Don\'t count in totals" rules) when nothing is stored', async () => {
    expect(await getIncludeNotCounted()).toBe(false);
  });

  it('persists ON across a cold read', async () => {
    await setIncludeNotCounted(true);
    resetIncludeNotCountedCache();
    expect(await getIncludeNotCounted()).toBe(true);
  });

  it('persists OFF again', async () => {
    await setIncludeNotCounted(true);
    await setIncludeNotCounted(false);
    resetIncludeNotCountedCache();
    expect(await getIncludeNotCounted()).toBe(false);
  });

  it('falls back to OFF when storage throws', async () => {
    const spy = jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('nope'));
    resetIncludeNotCountedCache();
    expect(await getIncludeNotCounted()).toBe(false);
    spy.mockRestore();
  });
});
