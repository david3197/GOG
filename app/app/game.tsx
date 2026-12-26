import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '../src/ui/AppText';
import { GameScreen } from '../src/ui/GameScreen';
import { colors } from '../src/theme';
import { useGameStore } from '../src/store/game';
import { useT } from '../src/store/settings';

export default function Game(): React.JSX.Element {
  const t = useT();
  const router = useRouter();
  const controller = useGameStore((s) => s.controller);
  const setup = useGameStore((s) => s.setup);
  const startGame = useGameStore((s) => s.startGame);
  const online = useGameStore((s) => s.online);
  const endGame = useGameStore((s) => s.endGame);

  useEffect(() => {
    if (!controller) router.replace('/');
  }, [controller, router]);

  if (!controller || !setup) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <AppText>{t('game.noGame')}</AppText>
      </View>
    );
  }
  return (
    <GameScreen
      controller={controller}
      setup={setup}
      onPlayAgain={() => {
        if (online) {
          endGame();
          router.replace('/');
        } else startGame(setup);
      }}
      onHome={() => {
        endGame();
        router.replace('/');
      }}
    />
  );
}
