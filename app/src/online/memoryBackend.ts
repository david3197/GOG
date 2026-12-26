import type { Action } from 'gog-engine';
import {
  CODE_LENGTH,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  RoomError,
  type GameSnapshot,
  type PublicRoomSummary,
  type RoomBackend,
  type RoomMeta,
  type RoomPlayer,
  type RoomSnapshot,
  type Visibility,
} from './types';

interface StoredRoom {
  meta: RoomMeta;
  players: Map<string, RoomPlayer>;
  actions: Record<string, { n: number; action: Action }>;
  states: Map<string, GameSnapshot>;
}

/** The shared store of an in-memory "server". Every MemoryRoomBackend of one store sees the same rooms. */
export class MemoryRoomStore {
  rooms = new Map<string, StoredRoom>();
  codes = new Map<string, string>();
  nextId = 1;
  private listeners = new Set<() => void>();
  changed(): void {
    for (const l of [...this.listeners]) l();
  }
  listen(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Used by tests, and as the fallback when no online service is configured (rooms then only work on one device). */
export class MemoryRoomBackend implements RoomBackend {
  constructor(
    private readonly store: MemoryRoomStore,
    readonly uid: string,
    private readonly random: () => number = Math.random,
  ) {}

  private snapshot(id: string): RoomSnapshot | null {
    const r = this.store.rooms.get(id);
    return r ? clone({ meta: r.meta, players: [...r.players.values()].sort((a, b) => a.joinedAt - b.joinedAt) }) : null;
  }

  private newCode(): string {
    for (;;) {
      const code = String(Math.floor(this.random() * 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
      if (!this.store.codes.has(code)) return code;
    }
  }

  async createRoom(o: { visibility: Visibility; name: string; maxPlayers: number; totalRounds?: number }): Promise<RoomMeta> {
    const id = `room${this.store.nextId++}`;
    const code = o.visibility === 'private' ? this.newCode() : null;
    const meta: RoomMeta = {
      id,
      code,
      visibility: o.visibility,
      host: this.uid,
      hostName: o.name,
      maxPlayers: Math.min(MAX_ROOM_PLAYERS, Math.max(MIN_ROOM_PLAYERS, o.maxPlayers)),
      totalRounds: o.totalRounds ?? 3,
      status: 'waiting',
      createdAt: this.store.nextId,
    };
    const room: StoredRoom = { meta, players: new Map(), actions: {}, states: new Map() };
    room.players.set(this.uid, { uid: this.uid, name: o.name, joinedAt: this.store.nextId++ });
    this.store.rooms.set(id, room);
    if (code) this.store.codes.set(code, id);
    this.store.changed();
    return clone(meta);
  }

  async listPublic(): Promise<PublicRoomSummary[]> {
    return [...this.store.rooms.values()]
      .filter((r) => r.meta.visibility === 'public' && r.meta.status === 'waiting')
      .map((r) => ({ meta: clone(r.meta), count: r.players.size }));
  }

  async joinRoom(roomId: string, name: string): Promise<RoomMeta> {
    const r = this.store.rooms.get(roomId);
    if (!r) throw new RoomError('ROOM_NOT_FOUND');
    if (r.meta.status !== 'waiting') throw new RoomError('ROOM_STARTED');
    if (!r.players.has(this.uid)) {
      if (r.players.size >= r.meta.maxPlayers) throw new RoomError('ROOM_FULL');
      r.players.set(this.uid, { uid: this.uid, name, joinedAt: this.store.nextId++ });
      this.store.changed();
    }
    return clone(r.meta);
  }

  async joinByCode(code: string, name: string): Promise<RoomMeta> {
    const id = this.store.codes.get(code);
    if (!id) throw new RoomError('BAD_CODE');
    return this.joinRoom(id, name);
  }

  async leaveRoom(roomId: string): Promise<void> {
    const r = this.store.rooms.get(roomId);
    if (!r) return;
    if (r.meta.host === this.uid) {
      if (r.meta.code) this.store.codes.delete(r.meta.code);
      r.meta.status = 'ended';
    } else if (r.meta.status === 'waiting') r.players.delete(this.uid);
    this.store.changed();
  }

  watchRoom(roomId: string, cb: (s: RoomSnapshot | null) => void): () => void {
    let last = '';
    const fire = (): void => {
      const s = this.snapshot(roomId);
      const key = JSON.stringify(s);
      if (key !== last) {
        last = key;
        cb(s);
      }
    };
    fire();
    return this.store.listen(fire);
  }

  async startGame(roomId: string): Promise<string[]> {
    const r = this.store.rooms.get(roomId);
    if (!r) throw new RoomError('ROOM_NOT_FOUND');
    if (r.meta.host !== this.uid) throw new RoomError('NOT_HOST');
    if (r.players.size < MIN_ROOM_PLAYERS) throw new RoomError('NOT_ENOUGH_PLAYERS');
    const seats = [...r.players.values()].sort((a, b) => (a.uid === r.meta.host ? -1 : b.uid === r.meta.host ? 1 : a.joinedAt - b.joinedAt)).map((p) => p.uid);
    r.meta.seats = seats;
    r.meta.status = 'playing';
    this.store.changed();
    return seats;
  }

  async pushAction(roomId: string, n: number, action: Action): Promise<void> {
    const r = this.store.rooms.get(roomId);
    if (!r) return;
    r.actions[this.uid] = { n, action: clone(action) };
    this.store.changed();
  }

  watchActions(roomId: string, cb: (a: Record<string, { n: number; action: Action }>) => void): () => void {
    let last = '';
    const fire = (): void => {
      const r = this.store.rooms.get(roomId);
      const key = JSON.stringify(r?.actions ?? {});
      if (r && key !== last) {
        last = key;
        cb(clone(r.actions));
      }
    };
    fire();
    return this.store.listen(fire);
  }

  async publishState(roomId: string, uid: string, snap: GameSnapshot): Promise<void> {
    const r = this.store.rooms.get(roomId);
    if (!r) return;
    r.states.set(uid, clone(snap));
    this.store.changed();
  }

  watchState(roomId: string, cb: (s: GameSnapshot | null) => void): () => void {
    let last = -1;
    const fire = (): void => {
      const s = this.store.rooms.get(roomId)?.states.get(this.uid) ?? null;
      const rev = s ? s.rev : -2;
      if (rev !== last) {
        last = rev;
        cb(s ? clone(s) : null);
      }
    };
    fire();
    return this.store.listen(fire);
  }
}
