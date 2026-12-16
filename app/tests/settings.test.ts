import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS, useSettings } from '../src/store/settings';
import { getLanguage } from '../src/i18n';

describe('settings persistence', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useSettings.setState({ language: 'ar', botLevel: 'medium', loaded: false });
  });

  it('defaults to Arabic and the medium bot', async () => {
    await useSettings.getState().load();
    expect(useSettings.getState()).toMatchObject({ language: 'ar', botLevel: 'medium', loaded: true });
  });

  it('saves and reloads the language and the last bot level', async () => {
    await useSettings.getState().setLanguage('en');
    await useSettings.getState().setBotLevel('hard');
    expect(await AsyncStorage.getItem(STORAGE_KEYS.language)).toBe('en');
    expect(await AsyncStorage.getItem(STORAGE_KEYS.botLevel)).toBe('hard');
    useSettings.setState({ language: 'ar', botLevel: 'easy', loaded: false });
    await useSettings.getState().load();
    expect(useSettings.getState()).toMatchObject({ language: 'en', botLevel: 'hard' });
    expect(getLanguage()).toBe('en');
  });

  it('ignores garbage in storage', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.language, 'fr');
    await AsyncStorage.setItem(STORAGE_KEYS.botLevel, 'godlike');
    await useSettings.getState().load();
    expect(useSettings.getState()).toMatchObject({ language: 'ar', botLevel: 'medium' });
  });
});
