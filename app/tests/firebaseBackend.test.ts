import { FirebaseRoomBackend } from '../src/online/firebaseBackend';

/** A tiny stand-in for the Realtime Database REST API and the anonymous sign-in endpoint. */
function fakeServer(): { f: typeof fetch; tree: Record<string, unknown>; requests: string[] } {
  const tree: Record<string, unknown> = {};
  const requests: string[] = [];
  let users = 0;
  const get = (path: string[]): unknown => path.reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined), tree) ?? null;
  const set = (path: string[], value: unknown): void => {
    let n = tree;
    path.slice(0, -1).forEach((k) => {
      if (typeof n[k] !== 'object' || n[k] === null) n[k] = {};
      n = n[k] as Record<string, unknown>;
    });
    const last = path[path.length - 1]!;
    if (value === null) delete n[last];
    else n[last] = JSON.parse(JSON.stringify(value));
  };
  const f = (async (url: string, init?: { method?: string; body?: string }) => {
    requests.push(`${init?.method ?? 'GET'} ${url.replace(/\?.*/, '')}`);
    if (url.includes('accounts:signUp')) {
      users += 1;
      return { ok: true, json: async () => ({ idToken: `tok${users}`, refreshToken: 'r', expiresIn: '3600', localId: `uid${users}` }) };
    }
    const m = /https:\/\/db\.test\/(.*)\.json\?auth=(.*)$/.exec(url);
    if (!m) throw new Error(`unexpected url ${url}`);
    const path = m[1]!.split('/').filter(Boolean);
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(init.body) as unknown) : undefined;
    if (method === 'GET') return { ok: true, json: async () => get(path) };
    if (method === 'DELETE') set(path, null);
    else if (method === 'PUT') set(path, body);
    else if (method === 'PATCH') for (const [k, v] of Object.entries(body as Record<string, unknown>)) set([...path, k], v);
    return { ok: true, json: async () => body ?? null };
  }) as unknown as typeof fetch;
  return { f, tree, requests };
}

describe('FirebaseRoomBackend (against a fake REST server)', () => {
  const mk = (srv: ReturnType<typeof fakeServer>) => new FirebaseRoomBackend({ apiKey: 'k', databaseURL: 'https://db.test', fetchImpl: srv.f });

  it('creates a private room with a five digit code, lists public rooms only, joins by code, starts the game', async () => {
    const srv = fakeServer();
    const host = mk(srv);
    const guest = mk(srv);
    const priv = await host.createRoom({ visibility: 'private', name: 'Host', maxPlayers: 2 });
    expect(priv.code).toMatch(/^\d{5}$/);
    const pub = await host.createRoom({ visibility: 'public', name: 'Host', maxPlayers: 3 });
    expect((await guest.listPublic()).map((r) => r.meta.id)).toEqual([pub.id]);
    await expect(guest.joinByCode('99999', 'G')).rejects.toMatchObject({ code: 'BAD_CODE' });
    expect((await guest.joinByCode(priv.code as string, 'G')).id).toBe(priv.id);
    await expect(mk(srv).joinRoom(priv.id, 'X')).rejects.toMatchObject({ code: 'ROOM_FULL' });
    const seats = await host.startGame(priv.id);
    expect(seats).toEqual([host.uid, guest.uid]);
    await expect(guest.joinRoom(priv.id, 'late')).rejects.toMatchObject({ code: 'ROOM_STARTED' });
  });

  it('writes the state of each player under their own uid only, and each player reads just their own', async () => {
    const srv = fakeServer();
    const host = mk(srv);
    const guest = mk(srv);
    const room = await host.createRoom({ visibility: 'public', name: 'H', maxPlayers: 2 });
    await guest.joinRoom(room.id, 'G');
    await host.publishState(room.id, guest.uid, { rev: 1, view: { phase: 'TURN_START' } as never, legal: [], events: [] });
    const got: unknown[] = [];
    const stop = guest.watchState(room.id, (s) => got.push(s));
    await new Promise((r) => setTimeout(r, 20));
    stop();
    expect(got[0]).toMatchObject({ rev: 1 });
    expect(srv.requests.some((r) => r.endsWith(`rooms/${room.id}/state/${guest.uid}.json`) && r.startsWith('PUT'))).toBe(true);
  });
});
