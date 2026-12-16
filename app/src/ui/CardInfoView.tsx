import React from 'react';
import { View } from 'react-native';
import type { TranslationKey } from '../i18n';
import { cardTitle } from '../content/cardContent';
import { displayText, getCardTexts } from '../content/cardTexts';
import { colors, radii } from '../theme';
import { useSettings, useT } from '../store/settings';
import { AppText } from './AppText';

/** Command of a contentKey (null for number cards), from the fixed deck table. */
const COMMAND_OF_KEY: Record<string, string> = {
  peter: 'SEE_OWN',
  thomas: 'PEEK_OTHER',
  zacchaeus: 'EXCHANGE',
  mary_magdalene: 'WIPEOUT',
  mark: 'TAKE_A_ROUND',
  scribes_pharisees: 'MESS_UP',
  matthew: 'GIVE_ONLY',
  adam_eve: 'ITS_UP_TO_YOU',
  paul: 'SWAP_AND_SEE',
  demas: 'THIEF',
};

export function commandOfKey(contentKey: string): string | null {
  return COMMAND_OF_KEY[contentKey] ?? null;
}

/** Placeholder art, titles, printed text, command explanation and the info bullets of one card. */
export function CardInfoView({ contentKey }: { contentKey: string }): React.JSX.Element {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const texts = getCardTexts(contentKey);
  const command = commandOfKey(contentKey);
  return (
    <View style={{ gap: 10, paddingBottom: 8 }} testID="card-info-view">
      <View
        testID="card-info-art"
        style={{
          height: 90,
          borderRadius: radii.card,
          backgroundColor: colors.surfaceAlt,
          borderWidth: 1,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppText style={{ color: colors.textMuted, fontSize: 12 }}>{t('info.art')}</AppText>
      </View>
      <AppText style={{ fontSize: 12, color: colors.textMuted }}>{cardTitle(contentKey, lang)}</AppText>
      {texts ? (
        <>
          {lang === 'ar' ? (
            <AppText testID="card-info-english-notice" style={{ fontSize: 11, color: colors.highlight }}>
              {t('info.englishNotice')}
            </AppText>
          ) : null}
          <AppText style={{ fontSize: 17, fontWeight: '800', writingDirection: 'ltr', textAlign: 'left' }}>
            {displayText(texts.printedTitle)}
          </AppText>
          <AppText style={{ writingDirection: 'ltr', textAlign: 'left' }}>{displayText(texts.printedText)}</AppText>
          {command ? (
            <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radii.button, padding: 8, gap: 2 }}>
              <AppText style={{ fontWeight: '800' }}>{t(`command.${command}` as TranslationKey)}</AppText>
              <AppText style={{ fontSize: 12, color: colors.textMuted }}>{t(`cmdinfo.${command}` as TranslationKey)}</AppText>
            </View>
          ) : null}
          {texts.info ? (
            <View style={{ gap: 6 }}>
              <AppText style={{ fontWeight: '800', writingDirection: 'ltr', textAlign: 'left' }}>
                {displayText(texts.info.heading)}
              </AppText>
              {texts.info.bullets.map((b, i) => (
                <AppText key={i} style={{ fontSize: 12, writingDirection: 'ltr', textAlign: 'left' }}>
                  {'\u2022 '}
                  {displayText(b)}
                </AppText>
              ))}
            </View>
          ) : (
            <AppText testID="card-info-none" style={{ color: colors.textMuted }}>
              {t('info.noMore')}
            </AppText>
          )}
        </>
      ) : null}
    </View>
  );
}
