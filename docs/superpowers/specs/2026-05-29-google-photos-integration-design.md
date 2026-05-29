# Google Photos Integration — Design Spec
**Date:** 2026-05-29  
**Status:** Approved

---

## Summary

Allow users to link a Google Photos album to each loved one's profile. The app syncs photos automatically in the background, stores remote references (no local downloads), and displays a randomly selected "Today's photo" hero on the profile page that rotates daily.

---

## Decisions Made

| Question | Decision |
|---|---|
| How are photos matched to a loved one? | User picks a Google Photos album (Google auto-creates face-grouped albums) |
| One-time import or ongoing sync? | Ongoing automatic background sync |
| Photo storage | Remote references only — `remote_url` + `thumbnail_uri`, no downloads |
| Google sign-in | Global account setting — sign in once, link albums per profile |
| Auth library | `@react-native-google-signin/google-signin` (native SDK) |
| Daily hero photo | Random photo from the album, rotated once per day |

---

## Google Cloud Setup (Prerequisite)

1. Project: **rememberapp-497804** — already created
2. Enable **Google Photos Library API** in APIs & Services
3. OAuth credentials:
   - **iOS** — `GoogleService-Info.plist` already at project root (`com.Jakeyboy.rememberapp`)
   - **Android** — `google-services.json` at project root (`com.jakeyboy.rememberapp`, SHA-1: `F0:32:6C:DF:BA:33:C3:67:BA:33:8C:A6:13:EE:BD:5D:10:7F:FD:0F`)
   - **Web client ID** — `1025188291674-rg8m0q6cjta1nomnfqeil0p8h68oerkb.apps.googleusercontent.com` (used as `webClientId` in code)
4. OAuth scope required: `https://www.googleapis.com/auth/photoslibrary.readonly`

---

## New Packages

| Package | Purpose |
|---|---|
| `@react-native-google-signin/google-signin` | Native Google Sign-In SDK (iOS + Android) |
| `expo-background-fetch` | Background sync scheduling |
| `expo-task-manager` | Background task registration |

---

## Architecture

### Components

| File | Responsibility |
|---|---|
| `src/services/googlePhotos.ts` | `signIn()`, `signOut()`, `fetchAlbums()`, `fetchMediaItems(albumId, pageToken?)` |
| `src/services/syncTask.ts` | Background task: iterate profiles → fetch → upsert → rotate daily photo |
| `app/settings.tsx` | New Settings screen — Google Photos connect/disconnect UI |
| `app/profile/[id].tsx` | Extended with album picker bottom sheet |
| `src/store/appStore.ts` | Add `isGoogleConnected: boolean` |

### UX Flow

1. **Settings screen** — "Connect Google Photos" button triggers native sign-in sheet. Shows connected state with email once signed in.
2. **Profile page** — "Link album…" button (visible only when Google is connected). Opens bottom sheet listing albums fetched from Google Photos API.
3. **After linking** — Profile shows hero photo with "📅 Today's photo" badge, album name, photo count, last synced time. "Sync now" and "Unlink" actions available.

---

## Data Model Changes

### `loved_ones` table — new columns

```sql
google_photos_album_id   TEXT
google_photos_album_name TEXT
daily_photo_id           TEXT
daily_photo_date         TEXT
last_synced_at           TEXT
```

### New `sync_state` table

```sql
CREATE TABLE IF NOT EXISTS sync_state (
  id             TEXT PRIMARY KEY,  -- = loved_one_id
  next_page_token TEXT,
  sync_status    TEXT DEFAULT 'idle',  -- idle | syncing | error
  error_message  TEXT
);
```

The `next_page_token` enables incremental sync — each run resumes from where the last left off rather than re-fetching all photos.

---

## Auth Flow

### Sign-in
1. `GoogleSignin.configure({ webClientId: '...', scopes: ['https://www.googleapis.com/auth/photoslibrary.readonly'] })`
2. User taps Connect → `GoogleSignin.signIn()`
3. On success → `GoogleSignin.getTokens()` → store `accessToken` in `expo-secure-store`
4. Set `isGoogleConnected: true` in Zustand store

### Token refresh
- Call `GoogleSignin.getTokens()` before every API request — the SDK handles silent refresh automatically. Never cache the token between requests.

### Sign-out
- Clear `expo-secure-store` token
- Set `isGoogleConnected: false` in Zustand
- Preserve `google_photos_album_id` on all `loved_ones` records — album links are restored automatically when the user signs back in

---

## Album Linking Flow

1. User taps "Link album…" on profile page
2. Call `GET https://photoslibrary.googleapis.com/v1/albums` with bearer token
3. Display bottom sheet with album list (name + item count)
4. User selects album → write `google_photos_album_id` + `google_photos_album_name` to `loved_ones` DB
5. Immediately trigger first sync for this profile (no waiting for background task)

---

## Background Sync

### Task registration
- `expo-task-manager` defines `GOOGLE_PHOTOS_SYNC` task at app start (in `app/_layout.tsx`)
- `expo-background-fetch` schedules it with minimum interval of 15 minutes (iOS OS controls actual frequency — effectively daily in practice)

### Sync logic (per profile with a linked album)
1. `GoogleSignin.getTokens()` — get fresh access token
2. `POST https://photoslibrary.googleapis.com/v1/mediaItems:search` with `{ albumId, pageSize: 100, pageToken: next_page_token }`
3. Upsert each result into `media_items`:
   - `source: 'google_photos'`
   - `remote_url` — full resolution URL
   - `thumbnail_uri` — `baseUrl + '=w400-h400'` (Google Photos URL parameter)
   - `taken_at` — from `mediaMetadata.creationTime`
4. Save `nextPageToken` back to `sync_state.next_page_token` (empty = sync complete for this run)
5. Update `loved_ones.last_synced_at`

### Daily photo rotation
- On each sync run: if `daily_photo_date` ≠ today's date
  - Select a random `media_items` record for this `loved_one_id`
  - Write its `id` to `loved_ones.daily_photo_id` and today's date to `daily_photo_date`

---

## Error Handling

- API 401 → call `GoogleSignin.signIn()` to re-authenticate; set `isGoogleConnected: false` if it fails
- API 429 (rate limit) → log to `sync_state.error_message`, skip this profile, retry next sync cycle
- Network unavailable → skip sync silently, background fetch will retry
- Album deleted from Google Photos → `fetchMediaItems` returns 404; clear `google_photos_album_id` and notify user via local notification

---

## Files Changed / Created

| File | Change |
|---|---|
| `src/services/googlePhotos.ts` | Full implementation |
| `src/services/syncTask.ts` | New — background task logic |
| `src/db/schema.ts` | New columns on `loved_ones`, new `sync_state` table |
| `src/store/appStore.ts` | Add `isGoogleConnected` |
| `app/_layout.tsx` | Register background task |
| `app/settings.tsx` | New screen |
| `app/profile/[id].tsx` | Album picker bottom sheet |
| `app.json` | Add `@react-native-google-signin` plugin |
| `google-services.json` | Already at project root |
| `GoogleService-Info.plist` | Already at project root |
