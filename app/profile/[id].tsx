import {
  View, Text, Image, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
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
  const [loaded, setLoaded] = useState(false);

  function loadProfile() {
    if (!db || !id) return;
    const row = db.getFirstSync<ProfileRow>(
      `SELECT id, display_name, google_photos_album_id, google_photos_album_name,
              daily_photo_id, daily_photo_date, last_synced_at
       FROM loved_ones WHERE id = ?`,
      [id],
    );
    setProfile(row ?? null);
    setLoaded(true);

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

  useFocusEffect(
    useCallback(() => {
      if (!db || !id) return;
      const row = db.getFirstSync<ProfileRow>(
        `SELECT id, display_name, google_photos_album_id, google_photos_album_name,
                daily_photo_id, daily_photo_date, last_synced_at
         FROM loved_ones WHERE id = ?`,
        [id],
      );
      setProfile(row ?? null);
      setLoaded(true);

      if (row?.daily_photo_id) {
        const media = db.getFirstSync<MediaRow>(
          'SELECT remote_url, thumbnail_uri FROM media_items WHERE id = ?',
          [row.daily_photo_id],
        );
        setHeroMedia(media ?? null);
      } else {
        setHeroMedia(null);
      }
    }, [id]),
  );

  async function handleAlbumSelect(album: GoogleAlbum) {
    if (!db || !id) return;
    setShowPicker(false);
    setSyncing(true);
    try {
      db.runSync(
        'UPDATE loved_ones SET google_photos_album_id = ?, google_photos_album_name = ? WHERE id = ?',
        [album.id, album.title, id],
      );
      await runSyncNow(id);
    } catch (e) {
      console.warn('Album link failed', e);
    } finally {
      setSyncing(false);
      loadProfile();
    }
  }

  async function handleSyncNow() {
    if (!id || !db) return;
    setSyncing(true);
    try {
      await runSyncNow(id);
    } catch (e) {
      console.warn('Sync failed', e);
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

  if (!loaded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#c084fc" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={{ color: '#888', fontSize: 15 }}>Profile not found.</Text>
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
            <Text style={styles.placeholderName}>{profile.display_name}</Text>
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
                <TouchableOpacity style={styles.actionBtn} onPress={handleUnlink} disabled={syncing}>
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
  heroImage: { ...StyleSheet.absoluteFill },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.25)',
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
  placeholderName: { color: '#fff', fontSize: 22, fontWeight: '700' },
});
