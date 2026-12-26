import { FirebaseRoomBackend } from './firebaseBackend';
import { ONLINE_CONFIG, onlineConfigured } from './config';
import type { RoomBackend } from './types';
import { RoomError } from './types';

let backend: (RoomBackend & { signIn?(): Promise<string> }) | null = null;

/** The online service of this build, or null when it is not configured (see config.ts). */
export function getBackend(): (RoomBackend & { signIn?(): Promise<string> }) | null {
  if (!onlineConfigured()) return null;
  backend ??= new FirebaseRoomBackend(ONLINE_CONFIG);
  return backend;
}

/** For tests and screens that need a different backend. */
export function setBackendForTests(b: RoomBackend | null): void {
  backend = b;
}

let name: string | null = null;
export function playerName(): string {
  name ??= `Player ${100 + Math.floor(Math.random() * 900)}`;
  return name;
}

/** Maps a failure to the key of its message. */
export function roomErrorKey(e: unknown): 'room.err.badCode' | 'room.err.full' | 'room.err.started' | 'room.err.notFound' | 'room.err.needTwo' | 'room.err.generic' {
  if (e instanceof RoomError) {
    switch (e.code) {
      case 'BAD_CODE':
        return 'room.err.badCode';
      case 'ROOM_FULL':
        return 'room.err.full';
      case 'ROOM_STARTED':
        return 'room.err.started';
      case 'ROOM_NOT_FOUND':
        return 'room.err.notFound';
      case 'NOT_ENOUGH_PLAYERS':
        return 'room.err.needTwo';
      default:
        return 'room.err.generic';
    }
  }
  return 'room.err.generic';
}
