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
  return GoogleSignin.hasPreviousSignIn();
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
