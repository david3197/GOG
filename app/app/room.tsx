import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../src/ui/AppText';
import { colors, MIN_TOUCH, radii } from '../src/theme';
import { useGameStore } from '../src/store/game';
import { useT } from '../src/store/settings';
import { GameHost } from '../src/online/host';
import { RemoteGameController } from '../src/online/RemoteGameController';
import { getBackend, roomErrorKey } from '../src/online/session';
import { MIN_ROOM_PLAYERS, type RoomSnapshot } from '../src/online/types';

/** The waiting room: the code (private), who is in, and the host's Start button. When the game starts everybody goes to it. */
export default function Room(): React.JSX.Element {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const backend = getBackend();
  const startOnline = useGameStore((s) => s.startOnline);
  const [snap, setSnap] = useState<RoomSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const hostRef = useRef<GameHost | null>(null);
  const connecting = useRef(false);
  const left = useRef(false);

  useEffect(() => {
    if (!backend || !id) return undefined;
    return backend.watchRoom(id, (s) => {
      if (!s) return;
      setSnap(s);
      if (s.meta.status === 'ended' && s.meta.host !== backend.uid) setClosed(true);
      if (s.meta.status === 'playing' && s.meta.seats && !connecting.current) {
        connecting.current = true;
        const seat = s.meta.seats.indexOf(backend.uid);
        if (seat < 0) return;
        void RemoteGameController.connect(backend, id, seat).then((controller) => {
          left.current = true;
          startOnline(controller, { botCount: 2, botLevel: 'medium' }, {
            leave: () => {
              hostRef.current?.dispose();
              void backend.leaveRoom(id);
            },
          });
          router.replace('/game');
        });
      }
    });
  }, [backend, id, router, startOnline]);

  // Leaving before the game starts: a guest leaves the list, a host closes the room.
  useEffect(
    () => () => {
      if (backend && id && !left.current) void backend.leaveRoom(id);
    },
    [backend, id],
  );

  if (!backend || !snap) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <AppText>{t('room.connecting')}</AppText>
      </View>
    );
  }
  const { meta, players } = snap;
  const isHost = meta.host === backend.uid;

  const start = async (): Promise<void> => {
    setError(null);
    try {
      const seats = await backend.startGame(meta.id);
      const host = new GameHost(backend, meta.id, seats, { seed: Math.floor(Math.random() * 0x7fffffff) + 1, totalRounds: meta.totalRounds });
      hostRef.current = host;
      host.start();
    } catch (e) {
      setError(t(roomErrorKey(e)));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView contentContainerStyle={{ alignItems: 'center', gap: 14, padding: 24 }}>
        {meta.code ? (
          <View style={{ alignItems: 'center', gap: 4 }}>
            <AppText style={{ color: colors.textMuted }}>{t('room.code')}</AppText>
            <AppText style={{ fontSize: 48, fontWeight: '900', color: colors.accent, letterSpacing: 12, writingDirection: 'ltr' }}>{meta.code}</AppText>
          </View>
        ) : (
          <AppText style={{ fontSize: 22, fontWeight: '900', color: colors.accent }}>{t('home.publicRoom')}</AppText>
        )}
        <AppText style={{ color: colors.textMuted }}>{t('room.players', { n: players.length, max: meta.maxPlayers })}</AppText>
        {meta.maxPlayers === 2 || players.length === 2 ? <AppText style={{ color: colors.textMuted, fontSize: 12 }}>{t('room.twoNoThief')}</AppText> : null}
        <View style={{ width: 320, maxWidth: '100%', backgroundColor: colors.surface, borderRadius: radii.sheet, padding: 14, gap: 8 }}>
          {players.map((p) => (
            <View key={p.uid} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText style={{ fontWeight: p.uid === backend.uid ? '900' : '600' }}>{p.name}</AppText>
              {p.uid === meta.host ? <AppText style={{ color: colors.cardGold }}>{t('room.host')}</AppText> : null}
            </View>
          ))}
        </View>
        {error ? <AppText style={{ backgroundColor: colors.toast, padding: 8, borderRadius: 8 }}>{error}</AppText> : null}
        {closed ? <AppText style={{ backgroundColor: colors.toast, padding: 8, borderRadius: 8 }}>{t('room.err.closed')}</AppText> : null}
        {isHost ? (
          <Pressable
            disabled={players.length < MIN_ROOM_PLAYERS}
            onPress={() => void start()}
            style={{ minHeight: 52, width: 260, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: players.length < MIN_ROOM_PLAYERS ? 0.45 : 1 }}
          >
            <AppText style={{ fontSize: 17, fontWeight: '900', color: colors.accentText }}>{t('room.start')}</AppText>
          </Pressable>
        ) : (
          <AppText style={{ color: colors.textMuted }}>{t('room.waiting')}</AppText>
        )}
        <Pressable
          onPress={() => router.replace('/')}
          style={{ minHeight: MIN_TOUCH, paddingHorizontal: 18, borderRadius: radii.button, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.cardGold }}
        >
          <AppText style={{ fontWeight: '800' }}>{t('room.leave')}</AppText>
        </Pressable>
      </ScrollView>
    </View>
  );
}
