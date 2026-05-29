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
