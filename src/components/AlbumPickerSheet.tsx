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
