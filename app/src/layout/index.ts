/**
 * Pure, responsive layout for the table. One code path for portrait and landscape.
 * Nothing here knows about React Native or the engine.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type SeatSide = 'bottom' | 'top' | 'left' | 'right';

export interface SeatLayout {
  /** Seat id: 0 is the local human. */
  seat: number;
  side: SeatSide;
  /** Whole seat (label strip plus cards). */
  area: Rect;
  /** Label strip (name, score, turn marker). */
  labelRect: Rect;
  /** Where the cards of the hand are placed. */
  cardsArea: Rect;
  /** Card size before rotation. */
  cardW: number;
  cardH: number;
  /** Visual rotation of every card of this seat, in degrees. */
  rotation: 0 | 90 | -90;
  /** "horizontal": cards in a row. "vertical": cards stacked in a column. */
  flow: 'horizontal' | 'vertical';
}

export interface SlotRect {
  /** Visual bounding box of the card (already swapped for rotated cards). */
  rect: Rect;
  /** Unrotated card size, for a view that is rotated around its centre. */
  cardW: number;
  cardH: number;
  rotation: 0 | 90 | -90;
}

export interface Layout {
  orientation: 'portrait' | 'landscape';
  width: number;
  height: number;
  safe: Rect;
  /** Table background: a dark ellipse inscribed in this rect. */
  table: Rect;
  ellipse: { cx: number; cy: number; rx: number; ry: number };
  seats: SeatLayout[];
  drawPile: Rect;
  discardPile: Rect;
  drawnSpot: Rect;
  actionBar: Rect;
  infoPanel: Rect;
  /** Sheets cover this rect: a bottom sheet in portrait, a side panel in landscape. */
  sheet: { placement: 'bottom' | 'side'; rect: Rect };
  card: { w: number; h: number };
}

export interface LayoutInput {
  width: number;
  height: number;
  playerCount: 2 | 3 | 4 | number;
  safeArea: SafeArea;
}

export const MIN_CARD_W = 44;
export const MAX_CARD_W = 88;
export const CARD_RATIO = 1.4;
const LABEL_H = 18;
/** Hands are laid out so that this many cards fit without overlap; bigger hands fan out. */
export const NOMINAL_HAND = 4;
/** The capacity the tests check for fanned hands. */
export const MAX_TESTED_HAND = 8;
const DRAWN_SCALE = 1.25;

const rectRight = (r: Rect): number => r.x + r.w;
const rectBottom = (r: Rect): number => r.y + r.h;

export function rectsOverlap(a: Rect, b: Rect): boolean {
  const eps = 0.001;
  return a.x < rectRight(b) - eps && b.x < rectRight(a) - eps && a.y < rectBottom(b) - eps && b.y < rectBottom(a) - eps;
}

export function rectInside(inner: Rect, outer: Rect): boolean {
  const eps = 0.001;
  return (
    inner.w > 0 &&
    inner.h > 0 &&
    inner.x >= outer.x - eps &&
    inner.y >= outer.y - eps &&
    rectRight(inner) <= rectRight(outer) + eps &&
    rectBottom(inner) <= rectBottom(outer) + eps
  );
}

/** Positions of the first `count` cards of a seat's hand. Bigger hands overlap (fan) inside `cardsArea`. */
export function handSlotRects(seat: SeatLayout, count: number): SlotRect[] {
  const out: SlotRect[] = [];
  if (count <= 0) return out;
  const gap = Math.max(4, Math.round(seat.cardW * 0.12));
  const area = seat.cardsArea;
  if (seat.flow === 'horizontal') {
    const natural = count * seat.cardW + (count - 1) * gap;
    const step = natural <= area.w || count === 1 ? seat.cardW + gap : (area.w - seat.cardW) / (count - 1);
    const total = seat.cardW + (count - 1) * step;
    const x0 = area.x + (area.w - total) / 2;
    for (let i = 0; i < count; i++) {
      out.push({
        rect: { x: x0 + i * step, y: area.y, w: seat.cardW, h: seat.cardH },
        cardW: seat.cardW,
        cardH: seat.cardH,
        rotation: seat.rotation,
      });
    }
    return out;
  }
  const along = seat.cardH;
  const natural = count * along + (count - 1) * gap;
  const step = natural <= area.h || count === 1 ? along + gap : (area.h - along) / (count - 1);
  const total = along + (count - 1) * step;
  const y0 = area.y + (area.h - total) / 2;
  for (let i = 0; i < count; i++) {
    out.push({
      rect: { x: area.x, y: y0 + i * step, w: seat.cardW, h: seat.cardH },
      cardW: seat.cardW,
      cardH: seat.cardH,
      rotation: seat.rotation,
    });
  }
  return out;
}

interface Sizes {
  cw: number;
  ch: number;
  g: number;
  pad: number;
  hbH: number;
  colW: number;
}

function sizesFor(cw: number): Sizes {
  const ch = Math.round(cw * CARD_RATIO);
  const g = Math.max(4, Math.round(cw * 0.12));
  const pad = g;
  return { cw, ch, g, pad, hbH: LABEL_H + ch + 2 * pad, colW: cw + 2 * pad };
}

function horizontalSeat(seat: number, side: 'top' | 'bottom', band: Rect, z: Sizes): SeatLayout {
  const area: Rect = { x: band.x + z.pad, y: band.y, w: band.w - 2 * z.pad, h: band.h };
  return {
    seat,
    side,
    area,
    labelRect: { x: area.x, y: area.y, w: area.w, h: LABEL_H },
    cardsArea: { x: area.x, y: area.y + LABEL_H + z.pad, w: area.w, h: z.ch },
    cardW: z.cw,
    cardH: z.ch,
    rotation: 0,
    flow: 'horizontal',
  };
}

function verticalSeat(seat: number, side: 'left' | 'right', col: Rect, z: Sizes): SeatLayout {
  return {
    seat,
    side,
    area: col,
    labelRect: { x: col.x, y: col.y, w: col.w, h: LABEL_H },
    cardsArea: { x: col.x + z.pad, y: col.y + LABEL_H + z.pad, w: z.cw, h: col.h - LABEL_H - 2 * z.pad },
    cardW: z.cw,
    cardH: z.ch,
    rotation: 0,
    flow: 'vertical',
  };
}

function build(input: LayoutInput, cw: number): Layout {
  const { width, height, safeArea } = input;
  const playerCount = input.playerCount;
  const safe: Rect = {
    x: safeArea.left,
    y: safeArea.top,
    w: width - safeArea.left - safeArea.right,
    h: height - safeArea.top - safeArea.bottom,
  };
  const landscape = width > height;
  const z = sizesFor(cw);
  const seats: SeatLayout[] = [];
  const dw = Math.round(z.cw * DRAWN_SCALE);
  const dh = Math.round(z.ch * DRAWN_SCALE);

  let actionBar: Rect;
  let infoPanel: Rect;
  let sheet: Layout['sheet'];
  let main: Rect;
  let humanBand: Rect;
  let topBand: Rect | null = null;
  let center: Rect;
  const hasTopSeat = playerCount === 2 || playerCount === 4;
  const hasSideSeats = playerCount === 4 || (playerCount === 3 && !landscape);
  const hasTopCorners = playerCount === 3 && landscape;

  if (!landscape) {
    const ah = Math.min(110, Math.max(84, Math.round(safe.h * 0.12)));
    const ih = Math.min(120, Math.max(56, Math.round(safe.h * 0.1)));
    actionBar = { x: safe.x, y: rectBottom(safe) - ah, w: safe.w, h: ah };
    humanBand = { x: safe.x, y: actionBar.y - z.hbH, w: safe.w, h: z.hbH };
    infoPanel = { x: safe.x + z.pad, y: humanBand.y - ih, w: safe.w - 2 * z.pad, h: ih - z.pad };
    if (hasTopSeat || hasTopCorners) topBand = { x: safe.x, y: safe.y, w: safe.w, h: z.hbH };
    const midTop = topBand ? rectBottom(topBand) : safe.y;
    main = { x: safe.x, y: midTop, w: safe.w, h: humanBand.y - ih - midTop };
    const sheetH = Math.round(safe.h * 0.45);
    sheet = { placement: 'bottom', rect: { x: safe.x, y: rectBottom(safe) - sheetH, w: safe.w, h: sheetH } };
    const side = hasSideSeats ? z.colW : 0;
    center = { x: main.x + side, y: main.y, w: main.w - 2 * side, h: main.h };
    if (hasSideSeats) {
      const colH = main.h - z.pad;
      seats.push(verticalSeat(1, 'left', { x: main.x + z.pad, y: main.y + z.pad / 2, w: z.colW - z.pad, h: colH }, z));
    }
  } else {
    const sideW = Math.min(340, Math.max(200, Math.round(safe.w * 0.3)));
    const side: Rect = { x: rectRight(safe) - sideW, y: safe.y, w: sideW, h: safe.h };
    const ah = Math.min(170, Math.max(110, Math.round(safe.h * 0.4)));
    actionBar = { x: side.x + z.pad, y: rectBottom(side) - ah, w: side.w - z.pad, h: ah };
    infoPanel = { x: side.x + z.pad, y: side.y + z.pad, w: side.w - z.pad, h: side.h - ah - 2 * z.pad };
    sheet = { placement: 'side', rect: side };
    main = { x: safe.x, y: safe.y, w: safe.w - sideW, h: safe.h };
    const colSpace = playerCount === 4 ? z.colW : 0;
    const inner: Rect = { x: main.x + colSpace, y: main.y, w: main.w - 2 * colSpace, h: main.h };
    humanBand = { x: inner.x, y: rectBottom(main) - z.hbH, w: inner.w, h: z.hbH };
    if (hasTopSeat || hasTopCorners) topBand = { x: inner.x, y: main.y, w: inner.w, h: z.hbH };
    const midTop = topBand ? rectBottom(topBand) : main.y;
    center = { x: inner.x, y: midTop, w: inner.w, h: humanBand.y - midTop };
    if (playerCount === 4) {
      seats.push(verticalSeat(1, 'left', { x: main.x + z.pad, y: main.y + z.pad / 2, w: z.colW - z.pad, h: main.h - z.pad }, z));
    }
  }

  // Seats. Seat 0 is the human at the bottom; the others spread around the table.
  const human = horizontalSeat(0, 'bottom', humanBand, z);
  const others: SeatLayout[] = [];
  if (playerCount === 2) {
    others.push(horizontalSeat(1, 'top', topBand as Rect, z));
  } else if (playerCount === 3) {
    if (landscape) {
      const tb = topBand as Rect;
      const half = tb.w / 2;
      others.push(horizontalSeat(1, 'top', { x: tb.x, y: tb.y, w: half, h: tb.h }, z));
      others.push(horizontalSeat(2, 'top', { x: tb.x + half, y: tb.y, w: half, h: tb.h }, z));
    } else {
      const left = seats.shift() as SeatLayout;
      const rightCol: Rect = {
        x: rectRight(main) - z.colW,
        y: main.y + z.pad / 2,
        w: z.colW - z.pad,
        h: main.h - z.pad,
      };
      others.push(left, verticalSeat(2, 'right', rightCol, z));
    }
  } else if (playerCount === 4) {
    const left = seats.shift() as SeatLayout;
    const rightX = landscape ? rectRight(main) - z.colW + z.pad : rectRight(main) - z.colW;
    const rightCol: Rect = {
      x: rightX,
      y: main.y + z.pad / 2,
      w: z.colW - z.pad,
      h: main.h - z.pad,
    };
    others.push(left, horizontalSeat(2, 'top', topBand as Rect, z), verticalSeat(3, 'right', rightCol, z));
  }
  // Seat ids follow the table order: bottom (0), then left, top, right.
  const ordered = [human, ...others].sort((a, b) => a.seat - b.seat);

  // Centre: draw pile, discard pile and the drawn-card spot.
  let drawPile: Rect;
  let discardPile: Rect;
  let drawnSpot: Rect;
  if (!landscape) {
    const rowW = 2 * z.cw + z.g;
    const total = z.ch + z.g * 2 + dh;
    const y0 = center.y + (center.h - total) / 2;
    const x0 = center.x + (center.w - rowW) / 2;
    drawPile = { x: x0, y: y0, w: z.cw, h: z.ch };
    discardPile = { x: x0 + z.cw + z.g, y: y0, w: z.cw, h: z.ch };
    drawnSpot = { x: center.x + (center.w - dw) / 2, y: y0 + z.ch + z.g * 2, w: dw, h: dh };
  } else {
    const rowW = 2 * z.cw + 3 * z.g + dw;
    const x0 = center.x + (center.w - rowW) / 2;
    const rowH = Math.max(z.ch, dh);
    const y0 = center.y + (center.h - rowH) / 2;
    drawPile = { x: x0, y: y0 + (rowH - z.ch) / 2, w: z.cw, h: z.ch };
    discardPile = { x: x0 + z.cw + z.g, y: y0 + (rowH - z.ch) / 2, w: z.cw, h: z.ch };
    drawnSpot = { x: x0 + 2 * z.cw + 3 * z.g, y: y0 + (rowH - dh) / 2, w: dw, h: dh };
  }

  // Table: an ellipse spanning the playing area between the hands.
  const tTop = topBand ? topBand.y + topBand.h / 2 : main.y;
  const tBottom = humanBand.y + z.pad;
  const table: Rect = { x: main.x, y: tTop, w: main.w, h: Math.max(0, tBottom - tTop) };
  const ellipse = { cx: table.x + table.w / 2, cy: table.y + table.h / 2, rx: table.w / 2, ry: table.h / 2 };

  return {
    orientation: landscape ? 'landscape' : 'portrait',
    width,
    height,
    safe,
    table,
    ellipse,
    seats: ordered,
    drawPile,
    discardPile,
    drawnSpot,
    actionBar,
    infoPanel,
    sheet,
    card: { w: z.cw, h: z.ch },
  };
}

/** Every rectangle that must not overlap another, with a name for test messages. */
export function layoutBlocks(layout: Layout): { name: string; rect: Rect }[] {
  const blocks: { name: string; rect: Rect }[] = [];
  for (const seat of layout.seats) blocks.push({ name: `seat${seat.seat}`, rect: seat.area });
  blocks.push({ name: 'drawPile', rect: layout.drawPile });
  blocks.push({ name: 'discardPile', rect: layout.discardPile });
  blocks.push({ name: 'drawnSpot', rect: layout.drawnSpot });
  blocks.push({ name: 'actionBar', rect: layout.actionBar });
  blocks.push({ name: 'infoPanel', rect: layout.infoPanel });
  return blocks;
}

/** Returns a list of problems (empty when the layout is valid). Used by the solver and by the tests. */
export function validateLayout(layout: Layout): string[] {
  const problems: string[] = [];
  const blocks = layoutBlocks(layout);
  for (const b of blocks) {
    if (!rectInside(b.rect, layout.safe)) problems.push(`${b.name} outside the safe area`);
  }
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      if (rectsOverlap(blocks[i]!.rect, blocks[j]!.rect)) problems.push(`${blocks[i]!.name} overlaps ${blocks[j]!.name}`);
    }
  }
  if (!rectInside(layout.table, layout.safe)) problems.push('table outside the safe area');
  if (!rectInside(layout.sheet.rect, layout.safe)) problems.push('sheet outside the safe area');
  for (const seat of layout.seats) {
    if (!rectInside(seat.cardsArea, seat.area)) problems.push(`seat${seat.seat} cards outside its area`);
    if (!rectInside(seat.labelRect, seat.area)) problems.push(`seat${seat.seat} label outside its area`);
    const nominal = handSlotRects(seat, NOMINAL_HAND);
    for (let i = 0; i < nominal.length; i++) {
      if (!rectInside(nominal[i]!.rect, seat.cardsArea)) problems.push(`seat${seat.seat} slot ${i} outside the cards area`);
      for (let j = i + 1; j < nominal.length; j++) {
        if (rectsOverlap(nominal[i]!.rect, nominal[j]!.rect)) problems.push(`seat${seat.seat} slots ${i} and ${j} overlap`);
      }
    }
  }
  return problems;
}

/**
 * Computes the whole table layout. It picks the largest card width (44 to 88 px) whose layout is valid.
 * If even 44 px does not fit, the 44 px layout is returned (the screen is simply too small).
 */
export function computeLayout(input: LayoutInput): Layout {
  for (let cw = MAX_CARD_W; cw > MIN_CARD_W; cw--) {
    const layout = build(input, cw);
    if (validateLayout(layout).length === 0) return layout;
  }
  return build(input, MIN_CARD_W);
}
