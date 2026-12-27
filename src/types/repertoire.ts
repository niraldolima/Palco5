export const MAX_SONGS_PER_BLOCK = 5;

export type SongSourceType = 'local' | 'youtube_link';

export interface Block {
  id: string;
  name: string;
  category: string;
  notes: string;
  order: number;
  createdAt: number;
}

export interface AudioSpecs {
  sampleRate?: number;
  bitDepth?: number;
  channels?: number;
  codec?: string;
}

export interface Song {
  id: string;
  blockId: string;
  order: number;
  title: string;
  artist: string;
  key: string; // e.g. "Am", "C", "G#"
  bpm?: number;
  notes: string;
  sourceType: SongSourceType;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  duration?: number;
  specs?: AudioSpecs;
  youtubeUrl?: string;
  createdAt: number;
}

export interface StorageStats {
  usageBytes: number;
  quotaBytes: number;
  localAudioBytes: number;
  localSongCount: number;
  isPersisted: boolean;
}

export interface RepertoireBackup {
  app: 'Palco5';
  version: number;
  exportedAt: string;
  blocks: Block[];
  songs: Song[];
}

export const BLOCK_CATEGORIES = [
  'Eclético',
  'MPB',
  'Sertanejo',
  'Pop Rock',
  'Pagode & Samba',
  'Axé & Forró',
  'Internacional',
  'Flashback',
  'Gospel',
  'Bossa & Jazz',
  'Acústico',
  'Encerramento',
] as const;

export const MUSICAL_KEYS = [
  '',
  'C', 'Cm', 'C#', 'C#m', 'Db',
  'D', 'Dm', 'D#m', 'Eb', 'Ebm',
  'E', 'Em',
  'F', 'Fm', 'F#', 'F#m', 'Gb',
  'G', 'Gm', 'G#m', 'Ab', 'Abm',
  'A', 'Am', 'Bb', 'Bbm',
  'B', 'Bm',
] as const;
