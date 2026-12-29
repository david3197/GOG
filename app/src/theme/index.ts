/** Every color, size and spacing value of the app lives here so later phases can restyle without touching logic. */
export const colors = {
  /**
   * David's direction (Dec 16, 2026): the table is the deck's purple, the ground around it is
   * black and yellow so the screen looks brighter and more cheerful, and the cards are the
   * printed design itself. Type stays cream on black so it reads without a colour clash.
   */
  background: '#0A0A0C',
  surface: '#1C1726',
  surfaceAlt: '#2B2337',
  border: '#EFDA76',
  text: '#F6ECBE',
  textMuted: '#C9B6E4',
  accent: '#F2D14A',
  accentText: '#0A0A0C',
  danger: '#E0566B',
  success: '#7DE0A8',
  table: '#3F235E',
  tableBand: '#2E1847',
  tableEdge: '#F2D14A',
  cardNumber: '#3F235E',
  cardNumberText: '#F6ECBE',
  cardCommand: '#3F235E',
  cardCommandText: '#F6ECBE',
  cardBack: '#3F235E',
  cardBackText: '#EFDA76',
  cardBackBorder: '#AE9361',
  badge: '#EFDA76',
  badgeText: '#2A1A49',
  highlight: '#EFDA76',
  // The card the player picked, and a card they may pick: warm amber, so the only cool colours on the
  // table stay the printed cards themselves. Both are brighter than the resting gold edge (cardGold).
  selected: '#FFDE8A',
  selectable: '#F0A63C',
  /** The card lying on the ground once the player taps it, before they pick the card of theirs to swap. */
  groundSelected: '#3E8BFF',
  overlay: 'rgba(0,0,0,0.62)',
  toast: '#7A1F2D',
  cardGold: '#AE9361',
  cardGround: '#3F235E',
  cardInk: '#2A1A49',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radii = {
  card: 8,
  button: 10,
  sheet: 16,
  chip: 18,
} as const;

export const fontSizes = {
  small: 11,
  body: 14,
  title: 20,
  hero: 56,
} as const;

/** Minimum touch target in dp. */
export const MIN_TOUCH = 40;

/** Duration of the temporary highlight of a private reveal. */
export const REVEAL_MS = 3000;
