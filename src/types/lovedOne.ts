export type Relationship =
  | 'parent'
  | 'grandparent'
  | 'sibling'
  | 'child'
  | 'grandchild'
  | 'spouse'
  | 'partner'
  | 'friend'
  | 'other';

export type MediaSource = 'apple_photos' | 'google_photos' | 'local' | 'camera';

export type MediaType = 'photo' | 'video';

export type MontageType = 'daily_collage' | 'birthday' | 'anniversary' | 'custom';

export type MontageStatus = 'queued' | 'processing' | 'ready' | 'failed';

export type VoiceoverStatus = 'none' | 'pending' | 'generating' | 'ready' | 'failed';

export type MontageTheme = 'classic' | 'warm' | 'cool' | 'black_and_white' | 'vibrant';

export type MemoryMood = 'joyful' | 'reflective' | 'grateful' | 'bittersweet' | 'loving';

export type TtsProvider = 'elevenlabs' | 'openai' | 'google';

export interface LovedOne {
  id: string;
  display_name: string;
  nickname?: string;
  relationship: Relationship;
  date_of_birth?: string;
  date_of_passing?: string;
  profile_photo_url?: string;
  cover_color?: string;
  tags: string[];
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface MediaItem {
  id: string;
  loved_one_id: string;
  source: MediaSource;
  external_id?: string;
  media_type: MediaType;
  local_uri?: string;
  remote_url?: string;
  thumbnail_uri?: string;
  taken_at?: string;
  duration_sec?: number;
  width?: number;
  height?: number;
  is_favorite: boolean;
  caption?: string;
  location_label?: string;
  synced_at: string;
}

export interface Memory {
  id: string;
  loved_one_id: string;
  title?: string;
  body_text: string;
  audio_uri?: string;
  voiceover_uri?: string;
  voiceover_status: VoiceoverStatus;
  mood?: MemoryMood;
  memory_date?: string;
  linked_media: string[];
  is_pinned: boolean;
  created_at: string;
}

export interface Montage {
  id: string;
  loved_one_id: string;
  title: string;
  type: MontageType;
  status: MontageStatus;
  media_ids: string[];
  memory_ids: string[];
  duration_sec?: number;
  output_uri?: string;
  exported_to_library: boolean;
  theme?: MontageTheme;
  music_track?: string;
  generated_at: string;
}

export interface VoiceProfile {
  id: string;
  loved_one_id: string;
  provider: TtsProvider;
  voice_id: string;
  voice_name: string;
  speed: number;
  stability?: number;
  sample_uri?: string;
}

export interface NotificationSettings {
  id: string;
  loved_one_id: string;
  daily_memory_enabled: boolean;
  daily_time?: string;
  birthday_reminder: boolean;
  anniversary_reminder: boolean;
  reminder_days_before: number;
}
