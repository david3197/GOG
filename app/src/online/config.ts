/**
 * The online service is a Firebase Realtime Database, reached over its REST API (no extra package). Set these two
 * in the environment (Expo reads EXPO_PUBLIC_ variables) or in app/.env:
 *   EXPO_PUBLIC_FIREBASE_API_KEY=...
 *   EXPO_PUBLIC_FIREBASE_DB_URL=https://<your-project>-default-rtdb.firebaseio.com
 * and enable Anonymous sign-in in Authentication, then publish app/database.rules.json as the database rules.
 */
export const ONLINE_CONFIG = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  databaseURL: (process.env.EXPO_PUBLIC_FIREBASE_DB_URL ?? '').replace(/\/$/, ''),
};

export const onlineConfigured = (): boolean => ONLINE_CONFIG.apiKey !== '' && ONLINE_CONFIG.databaseURL !== '';
