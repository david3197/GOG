import type { Action } from 'gog-engine';
import { MqttConnection } from './mqtt';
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

/**
 * Rooms on a small public MQTT relay (WebSocket), so the game can be played online straight from the static build with
 * no account, no server of ours and no setup. The host device owns the engine state and publishes to each player only
 * that player's own point of view (see host.ts); the host is also the only writer of the room's meta and player list.
 *
 * The relay keeps no messages for later, so the host re-announces its room every couple of seconds: that is what makes
 * a room findable, and what hands the room to someone who arrives late. Topics, all under `gog2/`:
 *   r/<room>/meta            RoomMeta (host writes)          r/<room>/players  { uid: RoomPlayer } (host writes)
 *   r/<room>/join            { uid, name } from someone who wants in (host answers on jr/<uid>)
 *   r/<room>/jr/<uid>        { ok, meta } or { error } — the host's answer to that uid
 *   r/<room>/leave           { uid } — that player left before the game started
 *   r/<room>/sync            { uid } — someone just subscribed and wants the current picture
 *   r/<room>/act/<uid>       { n, action } from that player (the host reads them)
 *   r/<room>/state/<uid>     GameSnapshot for that player (host writes)
 *   c/<code>                 roomId of a private room (host re-announces)
 *   pub/<room>               a waiting public room, { meta, count } (host re-announces)
 */
const ROOT = 'gog2';
const ANNOUNCE_MS = 2500;
const CODE_WAIT_MS = 5000;
const META_WAIT_MS = 4000;
const LIST_WAIT_MS = 3000;
const JOIN_WAIT_MS = 6000;
const STALE_MS = 6 * 60 * 60 * 1000;

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const rand = (n: number): string => {
  let out = '';
  for (let i = 0; i < n; i++) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return out;
};

const parse = <T>(payload: string): T | null => {
  try {
    return JSON.parse(payload) as T;
  } catch {
    return null;
  }
};

const metaTopic = (id: string): string => `${ROOT}/r/${id}/meta`;
const playersTopic = (id: string): string => `${ROOT}/r/${id}/players`;
const joinTopic = (id: string): string => `${ROOT}/r/${id}/join`;
const replyTopic = (id: string, uid: string): string => `${ROOT}/r/${id}/jr/${uid}`;
const leaveTopic = (id: string): string => `${ROOT}/r/${id}/leave`;
const syncTopic = (id: string): string => `${ROOT}/r/${id}/sync`;
const stateTopic = (id: string, uid: string): string => `${ROOT}/r/${id}/state/${uid}`;
const codeTopic = (code: string): string => `${ROOT}/c/${code}`;
const publicTopic = (id: string): string => `${ROOT}/pub/${id}`;

export interface RelayOptions {
  /** Full WebSocket URL of the relay, e.g. wss://broker.emqx.io:8084/mqtt */
  url: string;
}

interface Hosted {
  meta: RoomMeta;
  players: Record<string, RoomPlayer>;
  states: Map<string, GameSnapshot>;
}

export class RelayRoomBackend implements RoomBackend {
  readonly uid: string;
  private readonly conn: MqttConnection;
  private hosted: Hosted | null = null;
  private beat: ReturnType<typeof setInterval> | null = null;
  private stopHost: (() => void)[] = [];

  constructor(o: RelayOptions) {
    this.uid = `u${rand(18)}`;
    this.conn = new MqttConnection(o.url);
  }

  /** Waits until the relay is reachable. */
  async connect(): Promise<void> {
    await this.conn.ready();
  }

  /** Resolves with the first message on `topic` that `match` accepts, or null after `waitMs`. */
  private waitFor<T>(topic: string, waitMs: number, match: (payload: string) => T | null): Promise<T | null> {
    return new Promise((resolve) => {
      let done = false;
      let stop: (() => void) | null = null;
      const finish = (value: T | null): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        stop?.();
        resolve(value);
      };
      stop = this.conn.subscribe(topic, (_t, payload) => {
        const value = match(payload);
        if (value !== null) finish(value);
      });
      const timer = setTimeout(() => finish(null), waitMs);
    });
  }

  private announce(): void {
    const h = this.hosted;
    if (!h) return;
    const { meta } = h;
    void this.conn.publish(metaTopic(meta.id), JSON.stringify(meta)).catch(() => undefined);
    void this.conn.publish(playersTopic(meta.id), JSON.stringify(h.players)).catch(() => undefined);
    if (meta.code) void this.conn.publish(codeTopic(meta.code), meta.id).catch(() => undefined);
    if (meta.visibility === 'public' && meta.status === 'waiting') {
      void this.conn.publish(publicTopic(meta.id), JSON.stringify({ meta, count: Object.keys(h.players).length })).catch(() => undefined);
    }
    for (const [uid, snap] of h.states) {
      void this.conn.publish(stateTopic(meta.id, uid), JSON.stringify(snap)).catch(() => undefined);
    }
  }

  /** Takes charge of a room: answers joins, keeps the room announced, and republishes on demand. */
  private host(meta: RoomMeta, players: Record<string, RoomPlayer>): void {
    this.stopHosting();
    this.hosted = { meta, players, states: new Map() };
    const roomId = meta.id;
    this.stopHost.push(
      this.conn.subscribe(joinTopic(roomId), (_t, payload) => {
        const req = parse<{ uid: string; name: string }>(payload);
        if (!req?.uid) return;
        const h = this.hosted;
        if (!h) return;
        const answer = (body: unknown): void => {
          void this.conn.publish(replyTopic(roomId, req.uid), JSON.stringify(body)).catch(() => undefined);
        };
        if (h.meta.status !== 'waiting') {
          answer({ error: 'ROOM_STARTED' });
          return;
        }
        if (!h.players[req.uid]) {
          if (Object.keys(h.players).length >= h.meta.maxPlayers) {
            answer({ error: 'ROOM_FULL' });
            return;
          }
          h.players = { ...h.players, [req.uid]: { uid: req.uid, name: req.name || 'Player', joinedAt: Date.now() } };
          this.announce();
        }
        answer({ ok: true, meta: h.meta });
      }),
      this.conn.subscribe(leaveTopic(roomId), (_t, payload) => {
        const req = parse<{ uid: string }>(payload);
        const h = this.hosted;
        if (!req?.uid || !h || !h.players[req.uid]) return;
        const next = { ...h.players };
        delete next[req.uid];
        h.players = next;
        h.states.delete(req.uid);
        this.announce();
      }),
      this.conn.subscribe(syncTopic(roomId), () => this.announce()),
    );
    this.announce();
    this.beat = setInterval(() => this.announce(), ANNOUNCE_MS);
  }

  private stopHosting(): void {
    for (const stop of this.stopHost) stop();
    this.stopHost = [];
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.hosted = null;
  }

  async createRoom(o: { visibility: Visibility; name: string; maxPlayers: number; totalRounds?: number }): Promise<RoomMeta> {
    await this.conn.ready();
    const id = `${Date.now().toString(36)}${rand(6)}`;
    let code: string | null = null;
    if (o.visibility === 'private') {
      // A code is free when nobody answers on its topic: the only rooms that publish there are live ones.
      for (let i = 0; i < 10 && !code; i++) {
        const c = String(Math.floor(Math.random() * 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
        const taken = await this.waitFor(codeTopic(c), 900, (p) => (p === '' ? null : p));
        if (taken === null) code = c;
      }
      if (!code) throw new Error('No free room code');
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
    this.host(meta, { [this.uid]: { uid: this.uid, name: o.name, joinedAt: Date.now() } });
    return meta;
  }

  async listPublic(): Promise<PublicRoomSummary[]> {
    await this.conn.ready();
    return new Promise((resolve) => {
      const found = new Map<string, PublicRoomSummary>();
      let stop: (() => void) | null = null;
      const finish = (): void => {
        stop?.();
        resolve([...found.values()].sort((a, b) => b.meta.createdAt - a.meta.createdAt));
      };
      const timer = setTimeout(finish, LIST_WAIT_MS);
      void timer;
      stop = this.conn.subscribe(`${ROOT}/pub/+`, (topic, payload) => {
        const id = topic.split('/').pop() ?? '';
        const v = parse<{ meta: RoomMeta; count: number }>(payload);
        if (!id || !v?.meta || v.meta.status !== 'waiting' || Date.now() - v.meta.createdAt > STALE_MS) return;
        found.set(id, { meta: v.meta, count: v.count ?? 0 });
      });
    });
  }

  async joinRoom(roomId: string, name: string): Promise<RoomMeta> {
    await this.conn.ready();
    const answer = this.waitFor(replyTopic(roomId, this.uid), JOIN_WAIT_MS, (payload) => parse<{ ok?: boolean; meta?: RoomMeta; error?: string }>(payload));
    await this.conn.publish(joinTopic(roomId), JSON.stringify({ uid: this.uid, name }));
    const reply = await answer;
    if (!reply) throw new RoomError('ROOM_NOT_FOUND');
    if (reply.error === 'ROOM_FULL') throw new RoomError('ROOM_FULL');
    if (reply.error === 'ROOM_STARTED') throw new RoomError('ROOM_STARTED');
    if (!reply.ok || !reply.meta) throw new RoomError('ROOM_NOT_FOUND');
    return reply.meta;
  }

  async joinByCode(code: string, name: string): Promise<RoomMeta> {
    await this.conn.ready();
    const roomId = await this.waitFor(codeTopic(code), CODE_WAIT_MS, (p) => (p === '' ? null : p));
    if (!roomId) throw new RoomError('BAD_CODE');
    return this.joinRoom(roomId, name);
  }

  async leaveRoom(roomId: string): Promise<void> {
    await this.conn.ready();
    const mine = this.hosted?.meta.id === roomId ? this.hosted.meta : null;
    if (mine) {
      const ended: RoomMeta = { ...mine, status: 'ended' };
      await this.conn.publish(metaTopic(roomId), JSON.stringify(ended)).catch(() => undefined);
      await this.conn.publish(publicTopic(roomId), '').catch(() => undefined);
      if (mine.code) await this.conn.publish(codeTopic(mine.code), '').catch(() => undefined);
      this.stopHosting();
      return;
    }
    await this.conn.publish(leaveTopic(roomId), JSON.stringify({ uid: this.uid })).catch(() => undefined);
  }

  watchRoom(roomId: string, cb: (s: RoomSnapshot | null) => void): () => void {
    let meta: RoomMeta | null = null;
    let players: Record<string, RoomPlayer> = {};
    let playersSeen = false;
    let last = '';
    const emit = (): void => {
      if (!meta || !playersSeen) return;
      const snap: RoomSnapshot = { meta, players: Object.values(players).sort((a, b) => a.joinedAt - b.joinedAt) };
      const key = JSON.stringify(snap);
      if (key === last) return;
      last = key;
      cb(snap);
    };
    const unMeta = this.conn.subscribe(metaTopic(roomId), (_t, payload) => {
      if (payload === '') {
        meta = null;
        cb(null);
        return;
      }
      const m = parse<RoomMeta>(payload);
      if (!m) return;
      meta = m;
      emit();
    });
    const unPlayers = this.conn.subscribe(playersTopic(roomId), (_t, payload) => {
      const v = parse<Record<string, RoomPlayer>>(payload);
      if (!v) return;
      players = v;
      playersSeen = true;
      emit();
    });
    // Ask the host for the current picture now instead of waiting for its next announcement.
    void this.conn.publish(syncTopic(roomId), JSON.stringify({ uid: this.uid })).catch(() => undefined);
    return () => {
      unMeta();
      unPlayers();
    };
  }

  async startGame(roomId: string): Promise<string[]> {
    await this.conn.ready();
    const h = this.hosted;
    if (!h || h.meta.id !== roomId) throw new RoomError('NOT_HOST');
    const players = Object.values(h.players);
    if (players.length < MIN_ROOM_PLAYERS) throw new RoomError('NOT_ENOUGH_PLAYERS');
    const seats = players
      .sort((a, b) => (a.uid === h.meta.host ? -1 : b.uid === h.meta.host ? 1 : a.joinedAt - b.joinedAt))
      .map((p) => p.uid);
    h.meta = { ...h.meta, status: 'playing', seats };
    await this.conn.publish(publicTopic(roomId), '').catch(() => undefined);
    this.announce();
    return seats;
  }

  async pushAction(roomId: string, n: number, action: Action): Promise<void> {
    await this.conn.publish(`${ROOT}/r/${roomId}/act/${this.uid}`, JSON.stringify({ n, action }));
  }

  watchActions(roomId: string, cb: (a: Record<string, { n: number; action: Action }>) => void): () => void {
    const all: Record<string, { n: number; action: Action }> = {};
    return this.conn.subscribe(`${ROOT}/r/${roomId}/act/+`, (topic, payload) => {
      const uid = topic.split('/').pop() ?? '';
      const v = parse<{ n: number; action: Action }>(payload);
      if (!uid || !v) return;
      all[uid] = v;
      cb({ ...all });
    });
  }

  async publishState(roomId: string, uid: string, snap: GameSnapshot): Promise<void> {
    this.hosted?.states.set(uid, snap);
    await this.conn.publish(stateTopic(roomId, uid), JSON.stringify(snap));
  }

  watchState(roomId: string, cb: (s: GameSnapshot | null) => void): () => void {
    const stop = this.conn.subscribe(stateTopic(roomId, this.uid), (_t, payload) => {
      if (payload === '') {
        cb(null);
        return;
      }
      const s = parse<GameSnapshot>(payload);
      if (s) cb(s);
    });
    void this.conn.publish(syncTopic(roomId), JSON.stringify({ uid: this.uid })).catch(() => undefined);
    return stop;
  }

  dispose(): void {
    this.stopHosting();
    this.conn.close();
  }
}
