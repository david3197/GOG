import React from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_VERSION, ENGINE_VERSION } from '../src/controller/engineInfo';
import type { Language } from '../src/i18n';
import { AppText } from '../src/ui/AppText';
import { colors, MIN_TOUCH, radii } from '../src/theme';
import { useSettings, useT } from '../src/store/settings';
import { VolumeSlider } from '../src/ui/VolumeSlider';
import { play } from '../src/audio/player';

const LANGS: Language[] = ['ar', 'en'];

export default function Settings(): React.JSX.Element {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useSettings((s) => s.language);
  const setLanguage = useSettings((s) => s.setLanguage);
  const soundOn = useSettings((s) => s.soundOn);
  const volume = useSettings((s) => s.volume);
  const setSoundOn = useSettings((s) => s.setSoundOn);
  const setVolume = useSettings((s) => s.setVolume);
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
        <View style={{ minHeight: MIN_TOUCH, borderRadius: radii.button, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 }}>
          <AppText>{t('settings.soundOn')}</AppText>
          <Switch
            value={soundOn}
            onValueChange={(on) => {
              void setSoundOn(on);
              if (on) setTimeout(() => play('place'), 50);
            }}
          />
        </View>
        <View style={{ borderRadius: radii.button, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 8 }}>
          <AppText style={{ color: colors.textMuted }}>
            {t('settings.volume')}: {Math.round(volume * 100)}%
          </AppText>
          <VolumeSlider
            value={volume}
            disabled={!soundOn}
            onChange={(v) => {
              void setVolume(v);
            }}
          />
          <Pressable onPress={() => play('success')} disabled={!soundOn} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
            <AppText style={{ color: colors.accent, fontWeight: '700' }}>▶</AppText>
          </Pressable>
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
