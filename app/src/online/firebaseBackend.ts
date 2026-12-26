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

export interface FirebaseOptions {
  apiKey: string;
  databaseURL: string;
  fetchImpl?: typeof fetch;
}

const POLL_ROOM_MS = 1500;
const POLL_ACTIONS_MS = 500;
const POLL_STATE_MS = 600;

/**
 * Rooms on a Firebase Realtime Database over REST. Anonymous sign-in gives every install a uid; reads are polled
 * (React Native has no EventSource). Data layout:
 *   /codes/{code} -> roomId          /publicRooms/{roomId} -> meta (waiting public rooms)
 *   /rooms/{id}/meta, /players/{uid}, /actions/{uid}, /state/{uid}
 * `state/{uid}` is readable only by that uid (see database.rules.json), so nobody can read another player's cards.
 */
export class FirebaseRoomBackend implements RoomBackend {
  uid = '';
  private idToken = '';
  private refreshToken = '';
  private expiresAt = 0;
  private readonly f: typeof fetch;

  constructor(private readonly o: FirebaseOptions) {
    this.f = o.fetchImpl ?? fetch;
  }

  private async token(): Promise<string> {
    if (this.idToken && Date.now() < this.expiresAt - 60_000) return this.idToken;
    if (this.refreshToken) {
      const res = await this.f(`https://securetoken.googleapis.com/v1/token?key=${this.o.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(this.refreshToken)}`,
      });
      const j = (await res.json()) as { id_token?: string; refresh_token?: string; expires_in?: string };
      if (j.id_token) {
        this.idToken = j.id_token;
        this.refreshToken = j.refresh_token ?? this.refreshToken;
        this.expiresAt = Date.now() + Number(j.expires_in ?? 3600) * 1000;
        return this.idToken;
      }
    }
    const res = await this.f(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${this.o.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    });
    const j = (await res.json()) as { idToken?: string; refreshToken?: string; expiresIn?: string; localId?: string };
    if (!j.idToken || !j.localId) throw new Error('Anonymous sign-in failed');
    this.idToken = j.idToken;
    this.refreshToken = j.refreshToken ?? '';
    this.uid = j.localId;
    this.expiresAt = Date.now() + Number(j.expiresIn ?? 3600) * 1000;
    return this.idToken;
  }

  /** Signs in (once) so that `uid` is known. */
  async signIn(): Promise<string> {
    await this.token();
    return this.uid;
  }

  private async call<T>(method: 'GET' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T | null> {
    const auth = await this.token();
    const res = await this.f(`${this.o.databaseURL}/${path}.json?auth=${auth}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Database ${method} ${path}: ${res.status}`);
    return (await res.json()) as T | null;
  }

  private poll<T>(read: () => Promise<T>, cb: (v: T) => void, ms: number): () => void {
    let stopped = false;
    let last = '';
    const tick = async (): Promise<void> => {
      try {
        const v = await read();
        const key = JSON.stringify(v);
        if (!stopped && key !== last) {
          last = key;
          cb(v);
        }
      } catch {
        // A failed poll is retried at the next tick.
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), ms);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }

  async createRoom(o: { visibility: Visibility; name: string; maxPlayers: number; totalRounds?: number }): Promise<RoomMeta> {
    await this.signIn();
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    let code: string | null = null;
    if (o.visibility === 'private') {
      for (let i = 0; i < 20 && !code; i++) {
        const c = String(Math.floor(Math.random() * 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
        if ((await this.call<string>('GET', `codes/${c}`)) === null) code = c;
      }
      if (!code) throw new Error('No free room code');
      await this.call('PUT', `codes/${code}`, id);
    }
    const meta: RoomMeta = {
      id,
      code,
      visibility: o.visibility,
      host: this.uid,
      hostName: o.name,
      maxPlayers: Math.min(MAX_ROOM_PLAYERS, Math.max(MIN_ROOM_PLAYERS, o.maxPlayers)),
      totalRounds: o.totalRounds ?? 3,
      status: 'waiting',
      createdAt: Date.now(),
    };
    await this.call('PUT', `rooms/${id}/meta`, meta);
    await this.call('PUT', `rooms/${id}/players/${this.uid}`, { uid: this.uid, name: o.name, joinedAt: Date.now() });
    if (o.visibility === 'public') await this.call('PUT', `publicRooms/${id}`, meta);
    return meta;
  }

  async listPublic(): Promise<PublicRoomSummary[]> {
    await this.signIn();
    const all = (await this.call<Record<string, RoomMeta>>('GET', 'publicRooms')) ?? {};
    const out: PublicRoomSummary[] = [];
    for (const meta of Object.values(all)) {
      if (meta.status !== 'waiting') continue;
      const players = (await this.call<Record<string, RoomPlayer>>('GET', `rooms/${meta.id}/players`)) ?? {};
      out.push({ meta, count: Object.keys(players).length });
    }
    return out.sort((a, b) => b.meta.createdAt - a.meta.createdAt);
  }

  async joinRoom(roomId: string, name: string): Promise<RoomMeta> {
    await this.signIn();
    const meta = await this.call<RoomMeta>('GET', `rooms/${roomId}/meta`);
    if (!meta) throw new RoomError('ROOM_NOT_FOUND');
    if (meta.status !== 'waiting') throw new RoomError('ROOM_STARTED');
    const players = (await this.call<Record<string, RoomPlayer>>('GET', `rooms/${roomId}/players`)) ?? {};
    if (!players[this.uid]) {
      if (Object.keys(players).length >= meta.maxPlayers) throw new RoomError('ROOM_FULL');
      await this.call('PUT', `rooms/${roomId}/players/${this.uid}`, { uid: this.uid, name, joinedAt: Date.now() });
    }
    return meta;
  }

  async joinByCode(code: string, name: string): Promise<RoomMeta> {
    await this.signIn();
    const id = await this.call<string>('GET', `codes/${code}`);
    if (!id) throw new RoomError('BAD_CODE');
    return this.joinRoom(id, name);
  }

  async leaveRoom(roomId: string): Promise<void> {
    await this.signIn();
    const meta = await this.call<RoomMeta>('GET', `rooms/${roomId}/meta`);
    if (!meta) return;
    if (meta.host === this.uid) {
      await this.call('PUT', `rooms/${roomId}/meta/status`, 'ended');
      await this.call('DELETE', `publicRooms/${roomId}`);
      if (meta.code) await this.call('DELETE', `codes/${meta.code}`);
    } else if (meta.status === 'waiting') await this.call('DELETE', `rooms/${roomId}/players/${this.uid}`);
  }

  watchRoom(roomId: string, cb: (s: RoomSnapshot | null) => void): () => void {
    return this.poll(
      async () => {
        await this.signIn();
        const meta = await this.call<RoomMeta>('GET', `rooms/${roomId}/meta`);
        if (!meta) return null;
        const players = Object.values((await this.call<Record<string, RoomPlayer>>('GET', `rooms/${roomId}/players`)) ?? {});
        return { meta, players: players.sort((a, b) => a.joinedAt - b.joinedAt) } as RoomSnapshot;
      },
      cb,
      POLL_ROOM_MS,
    );
  }

  async startGame(roomId: string): Promise<string[]> {
    await this.signIn();
    const meta = await this.call<RoomMeta>('GET', `rooms/${roomId}/meta`);
    if (!meta) throw new RoomError('ROOM_NOT_FOUND');
    if (meta.host !== this.uid) throw new RoomError('NOT_HOST');
    const players = Object.values((await this.call<Record<string, RoomPlayer>>('GET', `rooms/${roomId}/players`)) ?? {});
    if (players.length < MIN_ROOM_PLAYERS) throw new RoomError('NOT_ENOUGH_PLAYERS');
    const seats = players.sort((a, b) => (a.uid === meta.host ? -1 : b.uid === meta.host ? 1 : a.joinedAt - b.joinedAt)).map((p) => p.uid);
    await this.call('PATCH', `rooms/${roomId}/meta`, { status: 'playing', seats });
    await this.call('DELETE', `publicRooms/${roomId}`);
    return seats;
  }

  async pushAction(roomId: string, n: number, action: Action): Promise<void> {
    await this.signIn();
    await this.call('PUT', `rooms/${roomId}/actions/${this.uid}`, { n, action });
  }

  watchActions(roomId: string, cb: (a: Record<string, { n: number; action: Action }>) => void): () => void {
    return this.poll(
      async () => {
        await this.signIn();
        return (await this.call<Record<string, { n: number; action: Action }>>('GET', `rooms/${roomId}/actions`)) ?? {};
      },
      cb,
      POLL_ACTIONS_MS,
    );
  }

  async publishState(roomId: string, uid: string, snap: GameSnapshot): Promise<void> {
    await this.signIn();
    await this.call('PUT', `rooms/${roomId}/state/${uid}`, snap);
  }

  watchState(roomId: string, cb: (s: GameSnapshot | null) => void): () => void {
    return this.poll(
      async () => {
        await this.signIn();
        return await this.call<GameSnapshot>('GET', `rooms/${roomId}/state/${this.uid}`);
      },
      cb,
      POLL_STATE_MS,
    );
  }
}
