import AsyncStorage from '@react-native-async-storage/async-storage';
import { PROFILE_STORAGE_KEY, TOTAL_CHARACTERS, sanitizeUnlocked, useProfile } from '../src/store/profile';

describe('profile store', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useProfile.setState({ unlocked: [], loaded: false });
  });

  it('has 23 characters', () => {
    expect(TOTAL_CHARACTERS).toBe(23);
  });

  it('unlocks a character once', async () => {
    expect(await useProfile.getState().unlock('judas')).toBe(true);
    expect(await useProfile.getState().unlock('judas')).toBe(false);
    expect(useProfile.getState().unlocked).toEqual(['judas']);
  });

  it('ignores unknown contentKeys', async () => {
    expect(await useProfile.getState().unlock('not_a_card')).toBe(false);
    expect(useProfile.getState().unlocked).toEqual([]);
    expect(await AsyncStorage.getItem(PROFILE_STORAGE_KEY)).toBeNull();
  });

  it('persists and reloads', async () => {
    await useProfile.getState().unlock('mary');
    await useProfile.getState().unlock('peter');
    expect(JSON.parse((await AsyncStorage.getItem(PROFILE_STORAGE_KEY)) as string).sort()).toEqual(['mary', 'peter']);
    useProfile.setState({ unlocked: [], loaded: false });
    await useProfile.getState().load();
    expect(useProfile.getState().loaded).toBe(true);
    expect([...useProfile.getState().unlocked].sort()).toEqual(['mary', 'peter']);
  });

  it('ignores garbage in storage', async () => {
    await AsyncStorage.setItem(PROFILE_STORAGE_KEY, '{not json');
    await useProfile.getState().load();
    expect(useProfile.getState().unlocked).toEqual([]);

    await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(['jesus', 42, null, 'jesus', 'bogus', { a: 1 }, 'paul']));
    await useProfile.getState().load();
    expect([...useProfile.getState().unlocked].sort()).toEqual(['jesus', 'paul']);

    await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ unlocked: ['jesus'] }));
    await useProfile.getState().load();
    expect([...useProfile.getState().unlocked].sort()).toEqual(['jesus', 'paul']); // already unlocked ones stay
    expect(sanitizeUnlocked('x')).toEqual([]);
  });
});
