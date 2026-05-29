# Google Photos Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users link a Google Photos album to each loved one's profile, sync photos automatically in the background, and display a randomly-rotated daily hero photo on the profile page.

**Architecture:** Native Google Sign-In via `@react-native-google-signin/google-signin` (global account setting), album selection per profile stored in SQLite, background sync via `expo-background-fetch` that upserts remote references (no downloads) into `media_items` and rotates the daily hero photo.

**Tech Stack:** `@react-native-google-signin/google-signin`, `expo-background-fetch`, `expo-task-manager`, `expo-sqlite` (existing), `expo-crypto` (existing for UUID), `zustand` (existing)

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `src/db/schema.ts` | Modify | Add 5 new columns to `loved_ones`, add `sync_state` table, add migration runner |
| `src/store/appStore.ts` | Modify | Add `isGoogleConnected: boolean` + setter |
| `src/services/googlePhotos.ts` | Replace stub | `configureGoogleSignin`, `signIn`, `signOut`, `isSignedIn`, `fetchAlbums`, `fetchMediaItems` |
| `src/services/syncTask.ts` | Create | Background task definition + `registerSyncTask` + `runSyncNow` |
| `src/components/AlbumPickerSheet.tsx` | Create | Modal bottom sheet listing Google Photos albums |
| `app/settings.tsx` | Create | Google Photos connect/disconnect screen |
| `app/_layout.tsx` | Modify | Call `configureGoogleSignin`, register sync task, add `settings` Stack screen |
| `app/(tabs)/_layout.tsx` | Modify | Add Settings header button to Today tab |
| `app/profile/[id].tsx` | Replace | Hero photo + album link row + Sync now / Unlink actions |
| `app.json` | Modify | Add `@react-native-google-signin/google-signin` plugin with iOS URL scheme |
| `src/services/__tests__/syncTask.test.ts` | Create | Unit tests for pure sync logic helpers |

---

## Task 1: Install packages

**Files:** `package.json` (via expo install)

- [ ] **Step 1: Install the three new packages**

```bash
npx expo install @react-native-google-signin/google-signin expo-background-fetch expo-task-manager
```

Expected: packages added to `node_modules` and `package.json` dependencies, no errors.

- [ ] **Step 2: Verify TypeScript resolves them**

```bash
npx tsc --noEmit
```

Expected: exits 0 (no new errors).

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "feat: install google-signin, background-fetch, task-manager"
```

---

## Task 2: Set up jest for unit testing

**Files:**
- Create: `jest.config.js`
- Create: `src/services/__tests__/syncTask.test.ts` (initially empty, filled in Task 6)

- [ ] **Step 1: Install jest-expo**

```bash
npx expo install jest-expo jest @types/jest --save-dev
```

- [ ] **Step 2: Create `jest.config.js`**

```js
module.exports = {
  preset: 'jest-expo',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg)',
  ],
};
```

- [ ] **Step 3: Add test script to `package.json`**

In `package.json`, add to `"scripts"`:
```json
"test": "jest"
```

- [ ] **Step 4: Create placeholder test file**

Create `src/services/__tests__/syncTask.test.ts`:
```ts
describe('syncTask helpers', () => {
  it('placeholder', () => expect(true).toBe(true));
});
```

- [ ] **Step 5: Run tests to confirm setup works**

```bash
npm test
```

Expected: `1 test passed`.

- [ ] **Step 6: Commit**

```bash
git add jest.config.js package.json package-lock.json src/services/__tests__/syncTask.test.ts
git commit -m "chore: add jest-expo test setup"
```

---

## Task 3: DB schema — new columns + sync_state table

**Files:**
- Modify: `src/db/schema.ts`

- [ ] **Step 1: Write the failing test**

In `src/services/__tests__/syncTask.test.ts`, replace the placeholder:

```ts
import { getTodayString, buildThumbnailUrl } from '../syncTask';

describe('syncTask helpers', () => {
  describe('getTodayString', () => {
    it('returns YYYY-MM-DD format', () => {
      const result = getTodayString();
      expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('matches current date', () => {
      const now = new Date();
      const expected = now.toISOString().split('T')[0];
      expect(getTodayString()).toBe(expected);
    });
  });

  describe('buildThumbnailUrl', () => {
    it('appends Google Photos size parameter', () => {
      expect(buildThumbnailUrl('https://lh3.googleusercontent.com/abc'))
        .toBe('https://lh3.googleusercontent.com/abc=w400-h400');
    });
  });
});
```

- [ ] **Step 2: Run — confirm it fails**

```bash
npm test
```

Expected: FAIL — `Cannot find module '../syncTask'` (syncTask doesn't export these yet).

- [ ] **Step 3: Update `src/db/schema.ts` — add migration runner and new table**

Replace the full file:

```ts
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

const db = Platform.OS !== 'web' ? SQLite.openDatabaseSync('remember.db') : null;

export function initDatabase() {
  if (!db) return;

  db.execSync(`PRAGMA journal_mode = WAL;`);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS loved_ones (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      nickname TEXT,
      relationship TEXT NOT NULL,
      date_of_birth TEXT,
      date_of_passing TEXT,
      profile_photo_url TEXT,
      cover_color TEXT,
      tags TEXT DEFAULT '[]',
      is_archived INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_items (
      id TEXT PRIMARY KEY,
      loved_one_id TEXT NOT NULL REFERENCES loved_ones(id),
      source TEXT NOT NULL,
      external_id TEXT,
      media_type TEXT NOT NULL,
      local_uri TEXT,
      remote_url TEXT,
      thumbnail_uri TEXT,
      taken_at TEXT,
      duration_sec REAL,
      width INTEGER,
      height INTEGER,
      is_favorite INTEGER DEFAULT 0,
      caption TEXT,
      location_label TEXT,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      loved_one_id TEXT NOT NULL REFERENCES loved_ones(id),
      title TEXT,
      body_text TEXT NOT NULL,
      audio_uri TEXT,
      voiceover_uri TEXT,
      voiceover_status TEXT DEFAULT 'none',
      mood TEXT,
      memory_date TEXT,
      linked_media TEXT DEFAULT '[]',
      is_pinned INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS montages (
      id TEXT PRIMARY KEY,
      loved_one_id TEXT NOT NULL REFERENCES loved_ones(id),
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      status TEXT DEFAULT 'queued',
      media_ids TEXT DEFAULT '[]',
      memory_ids TEXT DEFAULT '[]',
      duration_sec REAL,
      output_uri TEXT,
      exported_to_library INTEGER DEFAULT 0,
      theme TEXT,
      music_track TEXT,
      generated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS voice_profiles (
      id TEXT PRIMARY KEY,
      loved_one_id TEXT NOT NULL UNIQUE REFERENCES loved_ones(id),
      provider TEXT NOT NULL,
      voice_id TEXT NOT NULL,
      voice_name TEXT NOT NULL,
      speed REAL DEFAULT 1.0,
      stability REAL,
      sample_uri TEXT
    );

    CREATE TABLE IF NOT EXISTS notification_settings (
      id TEXT PRIMARY KEY,
      loved_one_id TEXT NOT NULL UNIQUE REFERENCES loved_ones(id),
      daily_memory_enabled INTEGER DEFAULT 1,
      daily_time TEXT DEFAULT '08:00',
      birthday_reminder INTEGER DEFAULT 1,
      anniversary_reminder INTEGER DEFAULT 1,
      reminder_days_before INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sync_state (
      id TEXT PRIMARY KEY,
      next_page_token TEXT,
      sync_status TEXT DEFAULT 'idle',
      error_message TEXT
    );
  `);

  // Idempotent migrations — each ALTER is wrapped individually so
  // re-running on an existing DB (where columns already exist) is safe.
  const migrations = [
    `ALTER TABLE loved_ones ADD COLUMN google_photos_album_id TEXT`,
    `ALTER TABLE loved_ones ADD COLUMN google_photos_album_name TEXT`,
    `ALTER TABLE loved_ones ADD COLUMN daily_photo_id TEXT`,
    `ALTER TABLE loved_ones ADD COLUMN daily_photo_date TEXT`,
    `ALTER TABLE loved_ones ADD COLUMN last_synced_at TEXT`,
  ];
  for (const sql of migrations) {
    try { db.execSync(sql); } catch { /* column already exists — safe to ignore */ }
  }
}

export default db;
```

- [ ] **Step 4: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema.ts
git commit -m "feat: add google photos columns + sync_state table to schema"
```

---

## Task 4: Update Zustand store

**Files:**
- Modify: `src/store/appStore.ts`

- [ ] **Step 1: Add `isGoogleConnected` to the store**

Replace `src/store/appStore.ts`:

```ts
import { create } from 'zustand';
import type { LovedOne } from '@/types/lovedOne';

interface AppState {
  lovedOnes: LovedOne[];
  activeProfileId: string | null;
  isGoogleConnected: boolean;
  setLovedOnes: (people: LovedOne[]) => void;
  setActiveProfile: (id: string | null) => void;
  setIsGoogleConnected: (connected: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  lovedOnes: [],
  activeProfileId: null,
  isGoogleConnected: false,
  setLovedOnes: (lovedOnes) => set({ lovedOnes }),
  setActiveProfile: (activeProfileId) => set({ activeProfileId }),
  setIsGoogleConnected: (isGoogleConnected) => set({ isGoogleConnected }),
}));
```

- [ ] **Step 2: Type check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 3: Commit**

```bash
git add src/store/appStore.ts
git commit -m "feat: add isGoogleConnected to app store"
```

---

## Task 5: Implement `src/services/googlePhotos.ts`

**Files:**
- Replace: `src/services/googlePhotos.ts`

- [ ] **Step 1: Replace the stub with the full implementation**

```ts
import { GoogleSignin } from '@react-native-google-signin/google-signin';

const WEB_CLIENT_ID =
  '1025188291674-rg8m0q6cjta1nomnfqeil0p8h68oerkb.apps.googleusercontent.com';
const PHOTOS_SCOPE = 'https://www.googleapis.com/auth/photoslibrary.readonly';

export function configureGoogleSignin(): void {
  GoogleSignin.configure({
    webClientId: WEB_CLIENT_ID,
    scopes: [PHOTOS_SCOPE],
  });
}

export async function signIn(): Promise<void> {
  await GoogleSignin.signIn();
}

export async function signOut(): Promise<void> {
  await GoogleSignin.signOut();
}

export async function isSignedIn(): Promise<boolean> {
  return GoogleSignin.isSignedIn();
}

export interface GoogleAlbum {
  id: string;
  title: string;
  mediaItemsCount: string;
  coverPhotoBaseUrl?: string;
}

export async function fetchAlbums(): Promise<GoogleAlbum[]> {
  const { accessToken } = await GoogleSignin.getTokens();
  const albums: GoogleAlbum[] = [];
  let pageToken: string | undefined;

  do {
    const url = new URL('https://photoslibrary.googleapis.com/v1/albums');
    url.searchParams.set('pageSize', '50');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) throw new Error('UNAUTHENTICATED');
    if (!res.ok) throw new Error(`Albums fetch failed: ${res.status}`);

    const data = await res.json();
    if (data.albums) albums.push(...data.albums);
    pageToken = data.nextPageToken;
  } while (pageToken);

  return albums;
}

export interface GoogleMediaItem {
  id: string;
  baseUrl: string;
  mimeType: string;
  mediaMetadata: {
    creationTime: string;
    width: string;
    height: string;
    video?: { durationMillis: string };
  };
}

export interface FetchMediaItemsResult {
  items: GoogleMediaItem[];
  nextPageToken?: string;
}

export async function fetchMediaItems(
  albumId: string,
  pageToken?: string,
): Promise<FetchMediaItemsResult> {
  const { accessToken } = await GoogleSignin.getTokens();

  const res = await fetch(
    'https://photoslibrary.googleapis.com/v1/mediaItems:search',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        albumId,
        pageSize: 100,
        ...(pageToken ? { pageToken } : {}),
      }),
    },
  );

  if (res.status === 401) throw new Error('UNAUTHENTICATED');
  if (res.status === 404) throw new Error('ALBUM_NOT_FOUND');
  if (res.status === 429) throw new Error('RATE_LIMITED');
  if (!res.ok) throw new Error(`Media items fetch failed: ${res.status}`);

  const data = await res.json();
  return {
    items: data.mediaItems ?? [],
    nextPageToken: data.nextPageToken,
  };
}
```

- [ ] **Step 2: Type check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 3: Commit**

```bash
git add src/services/googlePhotos.ts
git commit -m "feat: implement google photos service (auth + albums + media items)"
```

---

## Task 6: Implement `src/services/syncTask.ts`

**Files:**
- Create: `src/services/syncTask.ts`
- Modify: `src/services/__tests__/syncTask.test.ts`

- [ ] **Step 1: Update the test file with real tests**

Replace `src/services/__tests__/syncTask.test.ts`:

```ts
import { getTodayString, buildThumbnailUrl } from '../syncTask';

describe('syncTask helpers', () => {
  describe('getTodayString', () => {
    it('returns YYYY-MM-DD format', () => {
      expect(getTodayString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('matches current local date', () => {
      const expected = new Date().toISOString().split('T')[0];
      expect(getTodayString()).toBe(expected);
    });
  });

  describe('buildThumbnailUrl', () => {
    it('appends Google Photos size parameter', () => {
      expect(buildThumbnailUrl('https://lh3.googleusercontent.com/abc'))
        .toBe('https://lh3.googleusercontent.com/abc=w400-h400');
    });

    it('works with any base URL', () => {
      expect(buildThumbnailUrl('https://example.com/photo'))
        .toBe('https://example.com/photo=w400-h400');
    });
  });
});
```

- [ ] **Step 2: Run — confirm tests fail**

```bash
npm test
```

Expected: FAIL — `Cannot find module '../syncTask'`.

- [ ] **Step 3: Create `src/services/syncTask.ts`**

```ts
import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { randomUUID } from 'expo-crypto';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { fetchMediaItems } from './googlePhotos';
import db from '@db/schema';

export const SYNC_TASK_NAME = 'GOOGLE_PHOTOS_SYNC';

export function getTodayString(): string {
  return new Date().toISOString().split('T')[0];
}

export function buildThumbnailUrl(baseUrl: string): string {
  return `${baseUrl}=w400-h400`;
}

interface SyncableProfile {
  id: string;
  google_photos_album_id: string;
  daily_photo_date: string | null;
}

async function syncProfile(profile: SyncableProfile): Promise<void> {
  if (!db) return;

  const state = db.getFirstSync<{ next_page_token: string | null }>(
    'SELECT next_page_token FROM sync_state WHERE id = ?',
    [profile.id],
  );

  db.runSync(
    'INSERT OR REPLACE INTO sync_state (id, sync_status) VALUES (?, ?)',
    [profile.id, 'syncing'],
  );

  try {
    const result = await fetchMediaItems(
      profile.google_photos_album_id,
      state?.next_page_token ?? undefined,
    );

    for (const item of result.items) {
      const isVideo = item.mimeType.startsWith('video/');
      const durationSec = item.mediaMetadata.video
        ? parseInt(item.mediaMetadata.video.durationMillis, 10) / 1000
        : null;

      db.runSync(
        `INSERT OR IGNORE INTO media_items
          (id, loved_one_id, source, external_id, media_type, remote_url,
           thumbnail_uri, taken_at, duration_sec, width, height, is_favorite, synced_at)
         VALUES (?, ?, 'google_photos', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          randomUUID(),
          profile.id,
          item.id,
          isVideo ? 'video' : 'photo',
          item.baseUrl,
          buildThumbnailUrl(item.baseUrl),
          item.mediaMetadata.creationTime,
          durationSec,
          parseInt(item.mediaMetadata.width, 10),
          parseInt(item.mediaMetadata.height, 10),
          new Date().toISOString(),
        ],
      );
    }

    db.runSync(
      'INSERT OR REPLACE INTO sync_state (id, next_page_token, sync_status) VALUES (?, ?, ?)',
      [profile.id, result.nextPageToken ?? null, 'idle'],
    );

    db.runSync(
      'UPDATE loved_ones SET last_synced_at = ? WHERE id = ?',
      [new Date().toISOString(), profile.id],
    );

    // Rotate daily photo if date has changed
    if (profile.daily_photo_date !== getTodayString()) {
      const randomPhoto = db.getFirstSync<{ id: string }>(
        'SELECT id FROM media_items WHERE loved_one_id = ? ORDER BY RANDOM() LIMIT 1',
        [profile.id],
      );
      if (randomPhoto) {
        db.runSync(
          'UPDATE loved_ones SET daily_photo_id = ?, daily_photo_date = ? WHERE id = ?',
          [randomPhoto.id, getTodayString(), profile.id],
        );
      }
    }
  } catch (err) {
    const message = String(err);
    db.runSync(
      'INSERT OR REPLACE INTO sync_state (id, sync_status, error_message) VALUES (?, ?, ?)',
      [profile.id, 'error', message],
    );

    if (message === 'Error: ALBUM_NOT_FOUND') {
      db.runSync(
        'UPDATE loved_ones SET google_photos_album_id = NULL, google_photos_album_name = NULL WHERE id = ?',
        [profile.id],
      );
    }
  }
}

// Task definition must be at module top-level (called when module loads)
TaskManager.defineTask(SYNC_TASK_NAME, async () => {
  if (!db) return BackgroundFetch.BackgroundFetchResult.NoData;

  const profiles = db.getAllSync<SyncableProfile>(
    `SELECT id, google_photos_album_id, daily_photo_date
     FROM loved_ones
     WHERE google_photos_album_id IS NOT NULL`,
  );

  if (profiles.length === 0) return BackgroundFetch.BackgroundFetchResult.NoData;

  await Promise.all(profiles.map(syncProfile));
  return BackgroundFetch.BackgroundFetchResult.NewData;
});

export async function registerSyncTask(): Promise<void> {
  const isRegistered = await TaskManager.isTaskRegisteredAsync(SYNC_TASK_NAME);
  if (!isRegistered) {
    await BackgroundFetch.registerTaskAsync(SYNC_TASK_NAME, {
      minimumInterval: 15 * 60,
      stopOnTerminate: false,
      startOnBoot: true,
    });
  }
}

export async function runSyncNow(lovedOneId: string): Promise<void> {
  if (!db) return;
  const profile = db.getFirstSync<SyncableProfile>(
    `SELECT id, google_photos_album_id, daily_photo_date
     FROM loved_ones
     WHERE id = ? AND google_photos_album_id IS NOT NULL`,
    [lovedOneId],
  );
  if (profile) await syncProfile(profile);
}
```

- [ ] **Step 4: Run tests — confirm they pass**

```bash
npm test
```

Expected: `4 tests passed`.

- [ ] **Step 5: Type check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 6: Commit**

```bash
git add src/services/syncTask.ts src/services/__tests__/syncTask.test.ts
git commit -m "feat: implement background sync task with daily photo rotation"
```

---

## Task 7: Update `app.json` and `app/_layout.tsx`

**Files:**
- Modify: `app.json`
- Modify: `app/_layout.tsx`

- [ ] **Step 1: Add the Google Sign-In plugin to `app.json`**

In `app.json`, add to the `"plugins"` array (after `"expo-router"`):

```json
[
  "@react-native-google-signin/google-signin",
  {
    "iosUrlScheme": "com.googleusercontent.apps.1025188291674-cdil5v3ld4gpcgp2se0j05rvuso455td"
  }
],
```

The `iosUrlScheme` value comes from `REVERSED_CLIENT_ID` in `GoogleService-Info.plist`.

- [ ] **Step 2: Update `app/_layout.tsx` to configure sign-in, check auth state, register sync task, and add settings route**

Replace `app/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { initDatabase } from '@db/schema';
import { configureGoogleSignin, isSignedIn } from '@/services/googlePhotos';
import { registerSyncTask } from '@/services/syncTask';
import { useAppStore } from '@store/appStore';

export default function RootLayout() {
  const setIsGoogleConnected = useAppStore((s) => s.setIsGoogleConnected);

  useEffect(() => {
    initDatabase();
    configureGoogleSignin();

    isSignedIn().then(setIsGoogleConnected).catch(() => setIsGoogleConnected(false));
    registerSyncTask().catch(console.warn);
  }, []);

  return (
    <>
      <StatusBar style="auto" />
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="profile/[id]" options={{ title: 'Profile' }} />
        <Stack.Screen name="profile/new" options={{ title: 'Add Loved One' }} />
        <Stack.Screen name="memory/[id]" options={{ title: 'Memory' }} />
        <Stack.Screen name="memory/new" options={{ title: 'Record Memory' }} />
        <Stack.Screen name="montage/[id]" options={{ title: 'Montage' }} />
      </Stack>
    </>
  );
}
```

- [ ] **Step 3: Type check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 4: Commit**

```bash
git add app.json app/_layout.tsx
git commit -m "feat: configure google sign-in and register background sync task on startup"
```

---

## Task 8: Create `app/settings.tsx`

**Files:**
- Create: `app/settings.tsx`
- Modify: `app/(tabs)/index.tsx` (add Settings header button)

- [ ] **Step 1: Create the Settings screen**

Create `app/settings.tsx`:

```tsx
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator,
} from 'react-native';
import { useState } from 'react';
import { signIn, signOut } from '@/services/googlePhotos';
import { useAppStore } from '@store/appStore';

export default function SettingsScreen() {
  const { isGoogleConnected, setIsGoogleConnected } = useAppStore();
  const [loading, setLoading] = useState(false);

  async function handleConnect() {
    setLoading(true);
    try {
      await signIn();
      setIsGoogleConnected(true);
    } catch (e) {
      console.warn('Google sign-in failed', e);
    } finally {
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    setLoading(true);
    try {
      await signOut();
      setIsGoogleConnected(false);
    } catch (e) {
      console.warn('Google sign-out failed', e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.sectionLabel}>Connected Accounts</Text>
      <View style={styles.row}>
        <View style={styles.googleBadge}>
          <Text style={styles.googleLetter}>G</Text>
        </View>
        <View style={styles.rowContent}>
          <Text style={styles.rowTitle}>Google Photos</Text>
          <Text style={styles.rowSubtitle}>
            {isGoogleConnected ? 'Connected' : 'Not connected'}
          </Text>
        </View>
        {loading ? (
          <ActivityIndicator color="#c084fc" />
        ) : (
          <TouchableOpacity
            style={[styles.button, isGoogleConnected && styles.buttonOutline]}
            onPress={isGoogleConnected ? handleDisconnect : handleConnect}
          >
            <Text style={[styles.buttonText, isGoogleConnected && styles.buttonTextOutline]}>
              {isGoogleConnected ? 'Disconnect' : 'Connect'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#0f0f1a' },
  sectionLabel: {
    fontSize: 11, color: '#888', textTransform: 'uppercase',
    letterSpacing: 1, marginBottom: 12,
  },
  row: {
    backgroundColor: '#1e1e3a', borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  googleBadge: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#4285F4',
    alignItems: 'center', justifyContent: 'center',
  },
  googleLetter: { color: '#fff', fontSize: 18, fontWeight: '700' },
  rowContent: { flex: 1 },
  rowTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  rowSubtitle: { color: '#888', fontSize: 12, marginTop: 2 },
  button: {
    backgroundColor: '#c084fc', paddingHorizontal: 14,
    paddingVertical: 7, borderRadius: 8,
  },
  buttonOutline: {
    backgroundColor: 'transparent', borderWidth: 1, borderColor: '#c084fc',
  },
  buttonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  buttonTextOutline: { color: '#c084fc' },
});
```

- [ ] **Step 2: Add Settings header button to the Today tab**

Replace `app/(tabs)/index.tsx`:

```tsx
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useLayoutEffect } from 'react';
import { useNavigation } from '@react-navigation/native';

export default function TodayScreen() {
  const router = useRouter();
  const navigation = useNavigation();

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => router.push('/settings')}
          style={{ marginRight: 16 }}
        >
          <Text style={{ fontSize: 22 }}>⚙️</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, router]);

  return (
    <View style={styles.container}>
      <Text style={styles.text}>Today — daily collage and memory highlights will appear here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 16, textAlign: 'center', paddingHorizontal: 24 },
});
```

- [ ] **Step 3: Type check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 4: Commit**

```bash
git add app/settings.tsx app/(tabs)/index.tsx
git commit -m "feat: add settings screen with google photos connect/disconnect"
```

---

## Task 9: Create `AlbumPickerSheet` component

**Files:**
- Create: `src/components/AlbumPickerSheet.tsx`

- [ ] **Step 1: Create the component**

Create `src/components/AlbumPickerSheet.tsx`:

```tsx
import {
  Modal, View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator, SafeAreaView,
} from 'react-native';
import { useEffect, useState } from 'react';
import { fetchAlbums, type GoogleAlbum } from '@/services/googlePhotos';

interface Props {
  visible: boolean;
  onSelect: (album: GoogleAlbum) => void;
  onClose: () => void;
}

export default function AlbumPickerSheet({ visible, onSelect, onClose }: Props) {
  const [albums, setAlbums] = useState<GoogleAlbum[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    setError(null);
    fetchAlbums()
      .then(setAlbums)
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Choose an Album</Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.close}>✕</Text>
          </TouchableOpacity>
        </View>

        {loading && <ActivityIndicator color="#c084fc" style={{ marginTop: 40 }} />}
        {error && <Text style={styles.error}>{error}</Text>}

        <FlatList
          data={albums}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.row} onPress={() => onSelect(item)}>
              <View style={styles.albumIcon}>
                <Text style={{ fontSize: 20 }}>📁</Text>
              </View>
              <View style={styles.rowContent}>
                <Text style={styles.albumTitle}>{item.title}</Text>
                <Text style={styles.albumCount}>
                  {item.mediaItemsCount ?? '—'} items
                </Text>
              </View>
            </TouchableOpacity>
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f1a' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', padding: 20, borderBottomWidth: 1,
    borderBottomColor: '#1e1e3a',
  },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  close: { color: '#888', fontSize: 20 },
  error: { color: '#f87171', padding: 20 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  albumIcon: {
    width: 44, height: 44, borderRadius: 8, backgroundColor: '#1e1e3a',
    alignItems: 'center', justifyContent: 'center',
  },
  rowContent: { flex: 1 },
  albumTitle: { color: '#fff', fontSize: 15, fontWeight: '500' },
  albumCount: { color: '#888', fontSize: 12, marginTop: 2 },
  separator: { height: 1, backgroundColor: '#1e1e3a', marginLeft: 72 },
});
```

- [ ] **Step 2: Type check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 3: Commit**

```bash
git add src/components/AlbumPickerSheet.tsx
git commit -m "feat: add album picker sheet component"
```

---

## Task 10: Update `app/profile/[id].tsx` with hero photo and album linking

**Files:**
- Replace: `app/profile/[id].tsx`

- [ ] **Step 1: Replace the placeholder with the full profile screen**

Replace `app/profile/[id].tsx`:

```tsx
import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useState, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import db from '@db/schema';
import { useAppStore } from '@store/appStore';
import { runSyncNow } from '@/services/syncTask';
import AlbumPickerSheet from '@components/AlbumPickerSheet';
import type { GoogleAlbum } from '@/services/googlePhotos';

interface ProfileRow {
  id: string;
  display_name: string;
  google_photos_album_id: string | null;
  google_photos_album_name: string | null;
  daily_photo_id: string | null;
  daily_photo_date: string | null;
  last_synced_at: string | null;
}

interface MediaRow {
  remote_url: string;
  thumbnail_uri: string;
}

export default function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isGoogleConnected = useAppStore((s) => s.isGoogleConnected);

  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [heroMedia, setHeroMedia] = useState<MediaRow | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [syncing, setSyncing] = useState(false);

  function loadProfile() {
    if (!db || !id) return;
    const row = db.getFirstSync<ProfileRow>(
      `SELECT id, display_name, google_photos_album_id, google_photos_album_name,
              daily_photo_id, daily_photo_date, last_synced_at
       FROM loved_ones WHERE id = ?`,
      [id],
    );
    setProfile(row ?? null);

    if (row?.daily_photo_id) {
      const media = db.getFirstSync<MediaRow>(
        'SELECT remote_url, thumbnail_uri FROM media_items WHERE id = ?',
        [row.daily_photo_id],
      );
      setHeroMedia(media ?? null);
    } else {
      setHeroMedia(null);
    }
  }

  useFocusEffect(useCallback(() => { loadProfile(); }, [id]));

  async function handleAlbumSelect(album: GoogleAlbum) {
    if (!db || !id) return;
    db.runSync(
      'UPDATE loved_ones SET google_photos_album_id = ?, google_photos_album_name = ? WHERE id = ?',
      [album.id, album.title, id],
    );
    setShowPicker(false);
    setSyncing(true);
    try {
      await runSyncNow(id);
    } finally {
      setSyncing(false);
      loadProfile();
    }
  }

  async function handleSyncNow() {
    if (!id) return;
    setSyncing(true);
    try {
      await runSyncNow(id);
    } finally {
      setSyncing(false);
      loadProfile();
    }
  }

  function handleUnlink() {
    if (!db || !id) return;
    db.runSync(
      'UPDATE loved_ones SET google_photos_album_id = NULL, google_photos_album_name = NULL WHERE id = ?',
      [id],
    );
    loadProfile();
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#c084fc" />
      </View>
    );
  }

  const formatSyncTime = (iso: string | null) => {
    if (!iso) return 'Never';
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <ScrollView style={styles.container}>
      {/* Hero photo */}
      <View style={styles.hero}>
        {heroMedia ? (
          <>
            <Image
              source={{ uri: heroMedia.thumbnail_uri }}
              style={styles.heroImage}
              resizeMode="cover"
            />
            <View style={styles.heroOverlay} />
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>📅 Today's photo</Text>
            </View>
            <Text style={styles.heroName}>{profile.display_name}</Text>
          </>
        ) : (
          <View style={styles.heroPlaceholder}>
            <Text style={styles.heroName}>{profile.display_name}</Text>
          </View>
        )}
      </View>

      {/* Google Photos album row */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Photos</Text>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Google Photos Album</Text>

          {profile.google_photos_album_id ? (
            <>
              <Text style={styles.albumName}>
                📁 {profile.google_photos_album_name}
              </Text>
              <Text style={styles.syncMeta}>
                Last synced: {formatSyncTime(profile.last_synced_at)}
              </Text>
              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={handleSyncNow}
                  disabled={syncing}
                >
                  {syncing
                    ? <ActivityIndicator size="small" color="#888" />
                    : <Text style={styles.actionBtnText}>Sync now</Text>
                  }
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionBtn} onPress={handleUnlink}>
                  <Text style={styles.actionBtnText}>Unlink</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : isGoogleConnected ? (
            <TouchableOpacity
              style={styles.linkBtn}
              onPress={() => setShowPicker(true)}
            >
              <Text style={styles.linkBtnText}>Link album…</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.notConnected}>
              Connect Google Photos in Settings to link an album.
            </Text>
          )}
        </View>
      </View>

      <AlbumPickerSheet
        visible={showPicker}
        onSelect={handleAlbumSelect}
        onClose={() => setShowPicker(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f1a' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { height: 220, backgroundColor: '#1a1a2e', position: 'relative' },
  heroImage: { ...StyleSheet.absoluteFillObject },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    background: 'transparent',
    backgroundColor: 'rgba(0,0,0,0)',
  },
  heroPlaceholder: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#1e1e3a',
  },
  heroBadge: {
    position: 'absolute', top: 12, right: 12,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20,
  },
  heroBadgeText: { color: '#ffffffcc', fontSize: 11 },
  heroName: {
    position: 'absolute', bottom: 14, left: 16,
    color: '#fff', fontSize: 22, fontWeight: '700',
  },
  section: { padding: 16 },
  sectionLabel: {
    fontSize: 11, color: '#888', textTransform: 'uppercase',
    letterSpacing: 1, marginBottom: 10,
  },
  card: { backgroundColor: '#1e1e3a', borderRadius: 12, padding: 16 },
  cardTitle: { color: '#fff', fontSize: 15, fontWeight: '600', marginBottom: 6 },
  albumName: { color: '#c084fc', fontSize: 13, marginBottom: 4 },
  syncMeta: { color: '#888', fontSize: 11, marginBottom: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1, backgroundColor: '#2a2a4a', paddingVertical: 8,
    borderRadius: 8, alignItems: 'center',
  },
  actionBtnText: { color: '#aaa', fontSize: 12 },
  linkBtn: {
    backgroundColor: 'rgba(192,132,252,0.1)', borderWidth: 1,
    borderColor: 'rgba(192,132,252,0.3)', borderRadius: 8,
    paddingVertical: 10, alignItems: 'center',
  },
  linkBtnText: { color: '#c084fc', fontSize: 13, fontWeight: '600' },
  notConnected: { color: '#888', fontSize: 12, lineHeight: 18 },
});
```

- [ ] **Step 2: Type check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 3: Commit**

```bash
git add app/profile/[id].tsx
git commit -m "feat: profile screen with daily hero photo and google photos album linking"
```

---

## Task 11: Final check

- [ ] **Step 1: Run all tests**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 2: Full TypeScript check**

```bash
npx tsc --noEmit
```

Expected: exits 0.

- [ ] **Step 3: Start the dev server and verify the app loads**

```bash
npx expo start --web --port 8081
```

Open http://localhost:8081 — confirm the Today tab loads with the ⚙️ header button. Tapping it should navigate to the Settings screen showing the Google Photos connect row.

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat: google photos integration complete"
```
