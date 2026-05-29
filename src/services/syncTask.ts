import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { randomUUID } from 'expo-crypto';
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
    `INSERT INTO sync_state (id, sync_status) VALUES (?, 'syncing')
     ON CONFLICT(id) DO UPDATE SET sync_status = 'syncing'`,
    [profile.id],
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
        `INSERT INTO media_items
          (id, loved_one_id, source, external_id, media_type, remote_url,
           thumbnail_uri, taken_at, duration_sec, width, height, is_favorite, synced_at)
         SELECT ?, ?, 'google_photos', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?
         WHERE NOT EXISTS (
           SELECT 1 FROM media_items WHERE external_id = ? AND loved_one_id = ?
         )`,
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
          // WHERE NOT EXISTS params:
          item.id,
          profile.id,
        ],
      );
    }

    db.runSync(
      `INSERT INTO sync_state (id, next_page_token, sync_status) VALUES (?, ?, 'idle')
       ON CONFLICT(id) DO UPDATE SET next_page_token = excluded.next_page_token, sync_status = 'idle'`,
      [profile.id, result.nextPageToken ?? null],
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
