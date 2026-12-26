import { applyAction, createGame, getLegalActions, getPlayerView } from 'gog-engine';
import type { Action } from 'gog-engine';
import { GameHost } from '../src/online/host';
import { MemoryRoomBackend, MemoryRoomStore } from '../src/online/memoryBackend';
import { RemoteGameController } from '../src/online/RemoteGameController';
import { rotateAction, rotateEvent, rotateView, rot, unrot, unrotateAction } from '../src/online/rotate';
import { isRoomCode, RoomError } from '../src/online/types';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

describe('seat rotation', () => {
  it('turns seats so that I am seat 0, and back again', () => {
    for (const n of [2, 3, 5, 7]) for (let me = 0; me < n; me++) for (let s = 0; s < n; s++) {
      expect(rot(me, me, n)).toBe(0);
      expect(unrot(rot(s, me, n), me, n)).toBe(s);
    }
  });
  it('a view and the actions in it survive a round trip through seat 3 of 5', () => {
    const state = createGame({ playerCount: 5, seed: 3 });
    const view = rotateView(getPlayerView(state, 3), 3);
    expect(view.viewer).toBe(0);
    expect(view.hands).toHaveLength(5);
    const a: Action = { type: 'RESOLVE_COMMAND', params: { command: 'PEEK_OTHER', targetPlayer: 1, slot: 2 } as never };
    expect(unrotateAction(rotateAction(a, 3, 5), 3, 5)).toEqual(a);
    expect(rotateAction(a, 3, 5)).toEqual({ type: 'RESOLVE_COMMAND', params: { command: 'PEEK_OTHER', targetPlayer: 3, slot: 2 } });
    const e = rotateEvent({ type: 'DRAW_PERFORMED', visibleTo: 'all', data: { player: 3, drawPileCount: 40 } }, 3, 5);
    expect((e.data as { player: number }).player).toBe(0);
  });
});

describe('rooms', () => {
  it('a private room has a five digit code, a public one is listed, a wrong code is refused', async () => {
    const store = new MemoryRoomStore();
    const host = new MemoryRoomBackend(store, 'h');
    const guest = new MemoryRoomBackend(store, 'g');
    const priv = await host.createRoom({ visibility: 'private', name: 'Host', maxPlayers: 2 });
    expect(isRoomCode(priv.code ?? '')).toBe(true);
    const pub = await host.createRoom({ visibility: 'public', name: 'Host', maxPlayers: 4 });
    expect(pub.code).toBeNull();
    const listed = await guest.listPublic();
    expect(listed.map((r) => r.meta.id)).toEqual([pub.id]); // private rooms are not listed
    await expect(guest.joinByCode('00000', 'G')).rejects.toMatchObject({ code: 'BAD_CODE' });
    expect((await guest.joinByCode(priv.code as string, 'G')).id).toBe(priv.id);
    expect(isRoomCode('1234')).toBe(false);
    expect(isRoomCode('12a45')).toBe(false);
  });
  it('a room is full at its size and closed once the game starts', async () => {
    const store = new MemoryRoomStore();
    const host = new MemoryRoomBackend(store, 'h');
    const room = await host.createRoom({ visibility: 'public', name: 'H', maxPlayers: 2 });
    await new MemoryRoomBackend(store, 'a').joinRoom(room.id, 'A');
    await expect(new MemoryRoomBackend(store, 'b').joinRoom(room.id, 'B')).rejects.toBeInstanceOf(RoomError);
    await host.startGame(room.id);
    expect((await new MemoryRoomBackend(store, 'c').listPublic())).toHaveLength(0);
  });
  it('only the host starts, and not alone', async () => {
    const store = new MemoryRoomStore();
    const host = new MemoryRoomBackend(store, 'h');
    const room = await host.createRoom({ visibility: 'public', name: 'H', maxPlayers: 3 });
    await expect(host.startGame(room.id)).rejects.toMatchObject({ code: 'NOT_ENOUGH_PLAYERS' });
    const g = new MemoryRoomBackend(store, 'g');
    await g.joinRoom(room.id, 'G');
    await expect(g.startGame(room.id)).rejects.toMatchObject({ code: 'NOT_HOST' });
  });
});

async function playRoom(players: number): Promise<{ finished: boolean; maxHiddenLeak: number; thiefRule: string }> {
  const store = new MemoryRoomStore();
  const backends = Array.from({ length: players }, (_, i) => new MemoryRoomBackend(store, `u${i}`));
  const room = await backends[0]!.createRoom({ visibility: 'private', name: 'P0', maxPlayers: players, totalRounds: 1 });
  for (let i = 1; i < players; i++) await backends[i]!.joinByCode(room.code as string, `P${i}`);
  const seats = await backends[0]!.startGame(room.id);
  const host = new GameHost(backends[0]!, room.id, seats, { seed: 11, totalRounds: 1 });
  host.start();
  await flush();
  const controllers = await Promise.all(seats.map((uid, seat) => RemoteGameController.connect(backends.find((b) => b.uid === uid)!, room.id, seat)));
  let leak = 0;
  const thiefRule = controllers[0]!.getView().config.thiefRule === 'off' ? 'off' : 'default';
  for (let step = 0; step < 6000; step++) {
    await flush();
    const views = controllers.map((c) => c.getView());
    if (views.every((v) => v.phase === 'GAME_OVER')) return { finished: true, maxHiddenLeak: leak, thiefRule };
    // Every player sees themselves as seat 0, and no hand but a finished round's shows a face.
    views.forEach((v) => {
      expect(v.viewer).toBe(0);
      if (v.phase !== 'ROUND_OVER' && v.phase !== 'GAME_OVER') for (const h of v.hands) for (const s of h) if (!s.hidden) leak += 1;
    });
    const who = controllers.find((c) => c.getLegalActions().length > 0);
    if (!who) continue;
    const legal = who.getLegalActions();
    who.submit(legal[(step * 7 + 3) % legal.length]!);
  }
  return { finished: false, maxHiddenLeak: leak, thiefRule };
}

describe('an online game', () => {
  it.each([2, 3, 4])('%i players play a whole game through the host, and nobody ever sees a hidden card', async (n) => {
    const r = await playRoom(n);
    expect(r.finished).toBe(true);
    expect(r.thiefRule).toBe(n === 2 ? 'off' : 'default');
    expect(r.maxHiddenLeak).toBe(0);
  }, 60000);

  it('the engine refuses an action from the wrong seat, so a guest cannot play the host turn', () => {
    const s = createGame({ playerCount: 2, seed: 4, thiefRule: 'off' });
    const actor = s.currentPlayer;
    const other = (actor + 1) % 2;
    const legal = getLegalActions(s, actor);
    expect(legal.length).toBeGreaterThan(0);
    expect(applyAction(s, other, legal[0]!).ok).toBe(false);
  });
});
