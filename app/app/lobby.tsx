import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../src/ui/AppText';
import { colors, MIN_TOUCH, radii } from '../src/theme';
import { useT } from '../src/store/settings';
import { getBackend, playerName, roomErrorKey } from '../src/online/session';
import { isRoomCode, MAX_ROOM_PLAYERS, MIN_ROOM_PLAYERS, type PublicRoomSummary } from '../src/online/types';

function Btn({ label, onPress, primary, disabled }: { label: string; onPress(): void; primary?: boolean; disabled?: boolean }): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={{
        minHeight: MIN_TOUCH,
        paddingHorizontal: 18,
        borderRadius: radii.button,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.45 : 1,
        backgroundColor: primary ? colors.accent : colors.surface,
        borderWidth: 2,
        borderColor: primary ? colors.accent : colors.cardGold,
      }}
    >
      <AppText style={{ fontWeight: '900', color: primary ? colors.accentText : colors.text }}>{label}</AppText>
    </Pressable>
  );
}

/** A public or a private room: create one, or join one (from the list, or with the five digit code). */
export default function Lobby(): React.JSX.Element {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isPrivate = mode === 'private';
  const backend = getBackend();
  const [size, setSize] = useState(4);
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [error, setError] = useState<string | null>(backend ? null : t('room.err.notConfigured'));
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!backend || isPrivate) return;
    try {
      setRooms(await backend.listPublic());
    } catch {
      // The next refresh tries again.
    }
  }, [backend, isPrivate]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 3000);
    return () => clearInterval(timer);
  }, [refresh]);

  const run = async (job: () => Promise<{ id: string }>): Promise<void> => {
    if (!backend || busy) return;
    setBusy(true);
    setError(null);
    try {
      const room = await job();
      router.replace(`/room?id=${room.id}`);
    } catch (e) {
      setError(t(roomErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView contentContainerStyle={{ alignItems: 'center', gap: 14, padding: 24 }}>
        <AppText style={{ fontSize: 22, fontWeight: '900', color: colors.accent }}>{t(isPrivate ? 'home.privateRoom' : 'home.publicRoom')}</AppText>
        {error ? <AppText style={{ color: colors.text, backgroundColor: colors.toast, padding: 8, borderRadius: 8 }}>{error}</AppText> : null}

        <View style={{ width: 340, maxWidth: '100%', backgroundColor: colors.surface, borderRadius: radii.sheet, padding: 14, gap: 10 }}>
          <AppText style={{ color: colors.textMuted }}>{t('room.size')}</AppText>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {Array.from({ length: MAX_ROOM_PLAYERS - MIN_ROOM_PLAYERS + 1 }, (_, i) => MIN_ROOM_PLAYERS + i).map((n) => (
              <Pressable
                key={n}
                onPress={() => setSize(n)}
                style={{ minWidth: 44, minHeight: 44, borderRadius: radii.chip, alignItems: 'center', justifyContent: 'center', backgroundColor: size === n ? colors.accent : colors.surfaceAlt, borderWidth: 1.5, borderColor: colors.cardGold }}
              >
                <AppText style={{ fontWeight: '800', color: size === n ? colors.accentText : colors.text }}>{n}</AppText>
              </Pressable>
            ))}
          </View>
          {size === 2 ? <AppText style={{ color: colors.textMuted, fontSize: 12 }}>{t('room.twoNoThief')}</AppText> : null}
          <Btn
            primary
            disabled={!backend || busy}
            label={t(isPrivate ? 'room.createPrivate' : 'room.createPublic')}
            onPress={() => void run(() => backend!.createRoom({ visibility: isPrivate ? 'private' : 'public', name: playerName(), maxPlayers: size }))}
          />
        </View>

        {isPrivate ? (
          <View style={{ width: 340, maxWidth: '100%', backgroundColor: colors.surface, borderRadius: radii.sheet, padding: 14, gap: 10 }}>
            <AppText style={{ color: colors.textMuted }}>{t('room.joinCode')}</AppText>
            <TextInput
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 5))}
              keyboardType="number-pad"
              maxLength={5}
              placeholder={t('room.codePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={{ minHeight: 52, borderRadius: 12, backgroundColor: colors.surfaceAlt, color: colors.text, fontSize: 28, fontWeight: '900', letterSpacing: 10, textAlign: 'center', writingDirection: 'ltr' }}
            />
            <Btn primary disabled={!backend || busy || !isRoomCode(code)} label={t('room.join')} onPress={() => void run(() => backend!.joinByCode(code, playerName()))} />
          </View>
        ) : (
          <View style={{ width: 340, maxWidth: '100%', backgroundColor: colors.surface, borderRadius: radii.sheet, padding: 14, gap: 10 }}>
            <AppText style={{ color: colors.textMuted }}>{t('room.openRooms')}</AppText>
            {rooms.length === 0 ? <AppText style={{ color: colors.textMuted }}>{t('room.none')}</AppText> : null}
            {rooms.map((r) => (
              <View key={r.meta.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontWeight: '800' }}>{r.meta.hostName}</AppText>
                  <AppText style={{ color: colors.textMuted, fontSize: 12 }}>{t('room.players', { n: r.count, max: r.meta.maxPlayers })}</AppText>
                </View>
                <Btn disabled={busy || r.count >= r.meta.maxPlayers} label={t('room.join')} onPress={() => void run(() => backend!.joinRoom(r.meta.id, playerName()))} />
              </View>
            ))}
          </View>
        )}

        <Btn label={t('common.back')} onPress={() => router.replace('/')} />
      </ScrollView>
    </View>
  );
}
