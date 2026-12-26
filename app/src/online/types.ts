import type { Action, GameEvent, PlayerView } from 'gog-engine';

export type Visibility = 'public' | 'private';

export interface RoomMeta {
  id: string;
  /** Five digits, only for private rooms. */
  code: string | null;
  visibility: Visibility;
  host: string;
  hostName: string;
  maxPlayers: number;
  totalRounds: number;
  status: 'waiting' | 'playing' | 'ended';
  createdAt: number;
  /** Player uids by engine seat, set when the game starts (host first). */
  seats?: string[];
}

export interface RoomPlayer {
  uid: string;
  name: string;
  joinedAt: number;
}

export interface RoomSnapshot {
  meta: RoomMeta;
  players: RoomPlayer[];
}

export interface PublicRoomSummary {
  meta: RoomMeta;
  count: number;
}

/** What the host publishes to one player after every change: all in that player's own point of view. */
export interface GameSnapshot {
  rev: number;
  view: PlayerView;
  legal: Action[];
  events: GameEvent[];
}

export type RoomErrorCode = 'ROOM_NOT_FOUND' | 'ROOM_FULL' | 'ROOM_STARTED' | 'BAD_CODE' | 'NOT_HOST' | 'NOT_ENOUGH_PLAYERS';

export class RoomError extends Error {
  constructor(public readonly code: RoomErrorCode) {
    super(code);
  }
}

export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 7;
export const CODE_LENGTH = 5;

/** The room code is exactly five digits. */
export const isRoomCode = (s: string): boolean => /^\d{5}$/.test(s);

export interface RoomBackend {
  readonly uid: string;
  createRoom(o: { visibility: Visibility; name: string; maxPlayers: number; totalRounds?: number }): Promise<RoomMeta>;
  listPublic(): Promise<PublicRoomSummary[]>;
  joinRoom(roomId: string, name: string): Promise<RoomMeta>;
  joinByCode(code: string, name: string): Promise<RoomMeta>;
  /** A guest leaves; when the host leaves the room is closed. */
  leaveRoom(roomId: string): Promise<void>;
  watchRoom(roomId: string, cb: (s: RoomSnapshot | null) => void): () => void;
  /** Host only: closes the room to newcomers and fixes the seats. Resolves to the uids by seat. */
  startGame(roomId: string): Promise<string[]>;
  pushAction(roomId: string, n: number, action: Action): Promise<void>;
  /** Host only: the latest action of every player, by uid. */
  watchActions(roomId: string, cb: (a: Record<string, { n: number; action: Action }>) => void): () => void;
  /** Host only: publishes the snapshot that player `uid` reads. */
  publishState(roomId: string, uid: string, snap: GameSnapshot): Promise<void>;
  /** The snapshot published for this client. */
  watchState(roomId: string, cb: (s: GameSnapshot | null) => void): () => void;
}
