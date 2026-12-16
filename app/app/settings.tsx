import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_VERSION, ENGINE_VERSION } from '../src/controller/engineInfo';
import type { Language } from '../src/i18n';
import { AppText } from '../src/ui/AppText';
import { colors, MIN_TOUCH, radii } from '../src/theme';
import { useSettings, useT } from '../src/store/settings';

const LANGS: Language[] = ['ar', 'en'];

export default function Settings(): React.JSX.Element {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useSettings((s) => s.language);
  const setLanguage = useSettings((s) => s.setLanguage);
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <AppText style={{ fontSize: 24, fontWeight: '900' }}>{t('settings.title')}</AppText>

        <AppText style={{ color: colors.textMuted }}>{t('settings.language')}</AppText>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {LANGS.map((l) => (
            <Pressable
              key={l}
              onPress={() => void setLanguage(l)}
              style={{
                minHeight: MIN_TOUCH,
                paddingHorizontal: 18,
                borderRadius: radii.chip,
                justifyContent: 'center',
                backgroundColor: language === l ? colors.accent : colors.surfaceAlt,
              }}
            >
              <AppText style={{ fontWeight: '700', color: language === l ? colors.accentText : colors.text }}>
                {t(`lang.${l}`)}
              </AppText>
            </Pressable>
          ))}
        </View>

        <AppText style={{ color: colors.textMuted }}>{t('settings.sound')}</AppText>
        <View style={{ opacity: 0.45, minHeight: MIN_TOUCH, borderRadius: radii.button, backgroundColor: colors.surface, justifyContent: 'center', paddingHorizontal: 14 }}>
          <AppText>{t('settings.soundSoon')}</AppText>
        </View>

        <AppText style={{ color: colors.textMuted }}>{t('settings.about')}</AppText>
        <View style={{ backgroundColor: colors.surface, borderRadius: radii.button, padding: 14, gap: 4 }}>
          <AppText>GOG</AppText>
          <AppText>
            {t('settings.appVersion')}: {APP_VERSION}
          </AppText>
          <AppText>
            {t('settings.engineVersion')}: {ENGINE_VERSION}
          </AppText>
        </View>

        <Pressable
          onPress={() => router.back()}
          style={{ minHeight: 48, borderRadius: radii.button, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
        >
          <AppText style={{ fontWeight: '700' }}>{t('common.back')}</AppText>
        </Pressable>
      </ScrollView>
    </View>
  );
}
