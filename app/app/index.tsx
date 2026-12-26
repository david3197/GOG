import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BotLevel } from 'gog-engine';
import { AppText } from '../src/ui/AppText';
import { colors, fontSizes, MIN_TOUCH, radii } from '../src/theme';
import { useGameStore } from '../src/store/game';
import { useSettings, useT } from '../src/store/settings';
import { TOTAL_CHARACTERS, useProfile } from '../src/store/profile';
import { formatNumber } from '../src/i18n';

const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];
const BOT_COUNTS: (2 | 3 | 4 | 5 | 6)[] = [2, 3, 4, 5, 6];

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress(): void }): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      style={{
        minHeight: MIN_TOUCH,
        minWidth: 64,
        paddingHorizontal: 14,
        borderRadius: radii.chip,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? colors.accent : colors.surfaceAlt,
        borderWidth: 1.5,
        borderColor: active ? colors.accent : colors.cardGold,
      }}
    >
      <AppText style={{ fontWeight: '800', color: active ? colors.accentText : colors.text }}>{label}</AppText>
    </Pressable>
  );
}

function BigButton({ label, onPress, primary }: { label: string; onPress(): void; primary?: boolean }): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      style={{
        minHeight: 52,
        width: 260,
        borderRadius: radii.button,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? colors.accent : colors.surface,
        borderWidth: 2,
        borderColor: primary ? colors.accent : colors.cardGold,
      }}
    >
      <AppText style={{ fontSize: 17, fontWeight: '900', color: primary ? colors.accentText : colors.text }}>{label}</AppText>
    </Pressable>
  );
}

export default function Home(): React.JSX.Element {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const botLevel = useSettings((s) => s.botLevel);
  const setBotLevel = useSettings((s) => s.setBotLevel);
  const startGame = useGameStore((s) => s.startGame);
  const lang = useSettings((s) => s.language);
  const unlocked = useProfile((s) => s.unlocked);
  const profileLoaded = useProfile((s) => s.loaded);
  const loadProfile = useProfile((s) => s.load);
  useEffect(() => {
    if (!profileLoaded) void loadProfile();
  }, [profileLoaded, loadProfile]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [botCount, setBotCount] = useState<2 | 3 | 4 | 5 | 6>(2);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
        <View style={{ alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <AppText style={{ fontSize: fontSizes.hero, fontWeight: '900', color: colors.accent, writingDirection: 'ltr', letterSpacing: 8 }}>
            {t('home.title')}
          </AppText>
          <View style={{ height: 3, width: 150, backgroundColor: colors.cardGold, borderRadius: 2 }} />
          <AppText
            testID="character-counter"
            style={{ color: colors.textMuted, fontSize: 15, fontWeight: '700', marginTop: 2 }}
          >
            {t('home.discovered', {
              n: formatNumber(unlocked.length, lang),
              total: formatNumber(TOTAL_CHARACTERS, lang),
            })}
          </AppText>
        </View>
        {setupOpen ? (
          <View style={{ width: 300, maxWidth: '100%', backgroundColor: colors.surface, borderRadius: radii.sheet, padding: 16, gap: 12 }}>
            <AppText style={{ fontSize: 18, fontWeight: '800' }}>{t('home.setupTitle')}</AppText>
            <AppText style={{ color: colors.textMuted }}>{t('home.level')}</AppText>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {LEVELS.map((l) => (
                <Chip key={l} label={t(`level.${l}`)} active={botLevel === l} onPress={() => void setBotLevel(l)} />
              ))}
            </View>
            <AppText style={{ color: colors.textMuted }}>{t('home.bots')}</AppText>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {BOT_COUNTS.map((n) => (
                <Chip key={n} label={String(n)} active={botCount === n} onPress={() => setBotCount(n)} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
              <Chip label={t('common.cancel')} active={false} onPress={() => setSetupOpen(false)} />
              <Chip
                label={t('common.start')}
                active
                onPress={() => {
                  startGame({ botCount, botLevel });
                  setSetupOpen(false);
                  router.push('/game');
                }}
              />
            </View>
          </View>
        ) : (
          <>
            <BigButton label={t('home.privateRoom')} primary onPress={() => router.push('/lobby?mode=private')} />
            <BigButton label={t('home.publicRoom')} primary onPress={() => router.push('/lobby?mode=public')} />
            <BigButton label={t('home.play')} primary onPress={() => setSetupOpen(true)} />
            <BigButton label={t('home.profile')} onPress={() => router.push('/profile')} />
            <BigButton label={t('home.settings')} onPress={() => router.push('/settings')} />
          </>
        )}
      </ScrollView>
    </View>
  );
}
