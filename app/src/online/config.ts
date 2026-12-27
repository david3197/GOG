/**
 * Online rooms work out of the box through a small public MQTT relay over a WebSocket (no account, no server of ours,
 * nothing to configure), so the static build on GitHub Pages can host and join rooms.
 *
 * A Firebase Realtime Database can be used instead: set both of these (Expo reads EXPO_PUBLIC_ variables) or put them
 * in app/.env, enable Anonymous sign-in, and publish app/database.rules.json as the database rules:
 *   EXPO_PUBLIC_FIREBASE_API_KEY=...
 *   EXPO_PUBLIC_FIREBASE_DB_URL=https://<your-project>-default-rtdb.firebaseio.com
 */
export const RELAY_URL = process.env.EXPO_PUBLIC_RELAY_URL ?? 'wss://broker.emqx.io:8084/mqtt';

export const ONLINE_CONFIG = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  databaseURL: (process.env.EXPO_PUBLIC_FIREBASE_DB_URL ?? '').replace(/\/$/, ''),
};

export const onlineConfigured = (): boolean => ONLINE_CONFIG.apiKey !== '' && ONLINE_CONFIG.databaseURL !== '';
