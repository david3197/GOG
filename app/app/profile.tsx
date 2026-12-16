import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardTitle } from '../src/content/cardContent';
import { TEXT_KEYS } from '../src/content/cardTexts';
import { colors, MIN_TOUCH, radii } from '../src/theme';
import { TOTAL_CHARACTERS, useProfile } from '../src/store/profile';
import { formatNumber } from '../src/i18n';
import { useSettings, useT } from '../src/store/settings';
import { AppText } from '../src/ui/AppText';
import { CardBack } from '../src/ui/CardBack';
import { CardInfoView } from '../src/ui/CardInfoView';

const TILE_W = 96;
const TILE_H = 134;

export default function Profile(): React.JSX.Element {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const lang = useSettings((s) => s.language);
  const unlocked = useProfile((s) => s.unlocked);
  const load = useProfile((s) => s.load);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [hintKey, setHintKey] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText style={{ fontSize: 24, fontWeight: '900' }}>{t('profile.title')}</AppText>
          <AppText testID="profile-progress" style={{ fontWeight: '800', color: colors.accent, writingDirection: 'ltr' }}>
            {t('profile.progress', { n: formatNumber(unlocked.length, lang), total: formatNumber(TOTAL_CHARACTERS, lang) })}
          </AppText>
        </View>
        {hintKey ? (
          <AppText testID="profile-hint" style={{ color: colors.highlight }}>
            {t('profile.lockedHint')}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          {TEXT_KEYS.map((key) => {
            const isOpen = unlocked.includes(key);
            return (
              <Pressable
                key={key}
                testID={isOpen ? `character-${key}` : `locked-${key}`}
                onPress={() => (isOpen ? setOpenKey(key) : setHintKey(key))}
                style={{ width: TILE_W, alignItems: 'center', gap: 4 }}
              >
                {isOpen ? (
                  <View
                    style={{
                      width: TILE_W,
                      height: TILE_H,
                      borderRadius: radii.card,
                      backgroundColor: colors.cardNumber,
                      borderWidth: 1,
                      borderColor: colors.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 4,
                    }}
                  >
                    <AppText style={{ color: colors.cardNumberText, fontWeight: '700', textAlign: 'center' }}>
                      {cardTitle(key, lang)}
                    </AppText>
                  </View>
                ) : (
                  <View>
                    <CardBack width={TILE_W} height={TILE_H} />
                    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
                      <AppText style={{ fontSize: 30, fontWeight: '900', writingDirection: 'ltr' }}>?</AppText>
                    </View>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => router.back()}
          style={{ minHeight: MIN_TOUCH + 4, borderRadius: radii.button, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}
        >
          <AppText style={{ fontWeight: '700' }}>{t('common.back')}</AppText>
        </Pressable>
      </ScrollView>

      {openKey ? (
        <View
          testID="profile-info"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', padding: 16, paddingTop: insets.top + 16 }}
        >
          <View style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radii.sheet, padding: 12, gap: 8 }}>
            <AppText style={{ fontSize: 17, fontWeight: '800' }}>{cardTitle(openKey, lang)}</AppText>
            <ScrollView style={{ flex: 1 }}>
              <CardInfoView contentKey={openKey} />
            </ScrollView>
            <Pressable
              onPress={() => setOpenKey(null)}
              style={{ minHeight: MIN_TOUCH + 4, borderRadius: radii.button, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}
            >
              <AppText style={{ fontWeight: '700', color: colors.accentText }}>{t('common.close')}</AppText>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}
