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