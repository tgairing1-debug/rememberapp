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