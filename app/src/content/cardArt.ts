/**
 * The printed card faces, one image per design, extracted from David's Canva print files
 * ("arabic game beshoy" and "Final english cards", 6.5x9.5 in, Dec 2026) at the highest
 * resolution the PDFs hold (769x1122), downscaled to 440 px wide for the app.
 *
 * David's instruction (Dec 16): the cards are exactly the printed design in both languages, so
 * the app draws the face itself rather than rebuilding the frame in code.
 *
 * Keys are the contentKeys of gog/content/cards.json. Metro needs static require() calls.
 */
export type Lang = 'ar' | 'en';

export const CARD_FACE_AR: Record<string, number> = {
  jesus: require('../../assets/faces-ar/jesus.jpg'),
  mary: require('../../assets/faces-ar/mary.jpg'),
  john_baptist: require('../../assets/faces-ar/john_baptist.jpg'),
  widow_mites: require('../../assets/faces-ar/widow_mites.jpg'),
  theophany: require('../../assets/faces-ar/theophany.jpg'),
  lazarus: require('../../assets/faces-ar/lazarus.jpg'),
  feeding_5000: require('../../assets/faces-ar/feeding_5000.jpg'),
  cana: require('../../assets/faces-ar/cana.jpg'),
  sacraments: require('../../assets/faces-ar/sacraments.jpg'),
  resurrection_appearances: require('../../assets/faces-ar/resurrection_appearances.jpg'),
  fruit_of_spirit: require('../../assets/faces-ar/fruit_of_spirit.jpg'),
  ten_virgins: require('../../assets/faces-ar/ten_virgins.jpg'),
  judas: require('../../assets/faces-ar/judas.jpg'),
  adam_eve: require('../../assets/faces-ar/adam_eve.jpg'),
  scribes_pharisees: require('../../assets/faces-ar/scribes_pharisees.jpg'),
  mark: require('../../assets/faces-ar/mark.jpg'),
  matthew: require('../../assets/faces-ar/matthew.jpg'),
  peter: require('../../assets/faces-ar/peter.jpg'),
  paul: require('../../assets/faces-ar/paul.jpg'),
  thomas: require('../../assets/faces-ar/thomas.jpg'),
  demas: require('../../assets/faces-ar/demas.jpg'),
  zacchaeus: require('../../assets/faces-ar/zacchaeus.jpg'),
  mary_magdalene: require('../../assets/faces-ar/mary_magdalene.jpg'),
};

export const CARD_FACE_EN: Record<string, number> = {
  jesus: require('../../assets/faces-en/jesus.jpg'),
  mary: require('../../assets/faces-en/mary.jpg'),
  john_baptist: require('../../assets/faces-en/john_baptist.jpg'),
  widow_mites: require('../../assets/faces-en/widow_mites.jpg'),
  theophany: require('../../assets/faces-en/theophany.jpg'),
  lazarus: require('../../assets/faces-en/lazarus.jpg'),
  feeding_5000: require('../../assets/faces-en/feeding_5000.jpg'),
  cana: require('../../assets/faces-en/cana.jpg'),
  sacraments: require('../../assets/faces-en/sacraments.jpg'),
  resurrection_appearances: require('../../assets/faces-en/resurrection_appearances.jpg'),
  fruit_of_spirit: require('../../assets/faces-en/fruit_of_spirit.jpg'),
  ten_virgins: require('../../assets/faces-en/ten_virgins.jpg'),
  judas: require('../../assets/faces-en/judas.jpg'),
  adam_eve: require('../../assets/faces-en/adam_eve.jpg'),
  scribes_pharisees: require('../../assets/faces-en/scribes_pharisees.jpg'),
  mark: require('../../assets/faces-en/mark.jpg'),
  matthew: require('../../assets/faces-en/matthew.jpg'),
  peter: require('../../assets/faces-en/peter.jpg'),
  paul: require('../../assets/faces-en/paul.jpg'),
  thomas: require('../../assets/faces-en/thomas.jpg'),
  demas: require('../../assets/faces-en/demas.jpg'),
  zacchaeus: require('../../assets/faces-en/zacchaeus.jpg'),
  mary_magdalene: require('../../assets/faces-en/mary_magdalene.jpg'),
};

/** The printed face of a design in the given language. */
export function cardFace(contentKey: string, lang: Lang): number | undefined {
  return (lang === 'en' ? CARD_FACE_EN : CARD_FACE_AR)[contentKey];
}

/** The shared card back: the gold GOG hexagon on the sunburst, from the deck's PDF. */
export const CARD_BACK_ART: number = require('../../assets/back.jpg');
