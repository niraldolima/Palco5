import { useCallback, useEffect, useRef, useState } from 'react';
import { getAudioBlob } from '../db/storage';
import type { Block, Song } from '../types/repertoire';

const AUTO_ADVANCE_KEY = 'palco5_auto_advance';

export interface PlayerState {
  currentSong: Song | null;
  currentBlock: Block | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
  autoAdvance: boolean;
  wakeLockActive: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  nextSong: Song | null;
  songIndexInBlock: number;
  blockSongCount: number;
}

interface UseAudioPlayerOptions {
  blocks: Block[];
  songs: Song[];
}

function readInitialAutoAdvance(): boolean {
  try {
    return window.localStorage.getItem(AUTO_ADVANCE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function useAudioPlayer({ blocks, songs }: UseAudioPlayerOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const wakeLockWantedRef = useRef<boolean>(false);
  const autoAdvanceRef = useRef<boolean>(readInitialAutoAdvance());
  const playRequestIdRef = useRef<number>(0);

  const [currentSongId, setCurrentSongId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(readInitialAutoAdvance);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
    try {
      window.localStorage.setItem(AUTO_ADVANCE_KEY, String(autoAdvance));
    } catch {
      // Ignora em modo privado sem acesso ao localStorage
    }
  }, [autoAdvance]);

  // Ordenação linear global de blocos → músicas para navegação contínua
  const orderedBlockSongs = useCallback(
    (blockId: string) =>
      songs
        .filter((s) => s.blockId === blockId)
        .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    [songs],
  );

  const currentSong = currentSongId ? songs.find((s) => s.id === currentSongId) ?? null : null;
  const currentBlock = currentSong
    ? blocks.find((b) => b.id === currentSong.blockId) ?? null
    : null;

  const blockSongs = currentBlock ? orderedBlockSongs(currentBlock.id) : [];
  const songIndexInBlock = currentSong
    ? blockSongs.findIndex((s) => s.id === currentSong.id)
    : -1;

  const flatPlaylist = blocks.flatMap((b) => orderedBlockSongs(b.id));
  const flatIndex = currentSong ? flatPlaylist.findIndex((s) => s.id === currentSong.id) : -1;
  const prevSong = flatIndex > 0 ? flatPlaylist[flatIndex - 1] : null;
  const nextSong =
    flatIndex >= 0 && flatIndex < flatPlaylist.length - 1 ? flatPlaylist[flatIndex + 1] : null;

  const revokeUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const requestWakeLockSentinel = useCallback(async () => {
    if (!('wakeLock' in navigator)) return false;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        }
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  // Reacquire Wake Lock automatically when user returns to the app/tab
  useEffect(() => {
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        wakeLockWantedRef.current &&
        !wakeLockRef.current
      ) {
        void requestWakeLockSentinel();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [requestWakeLockSentinel]);

  const playSong = useCallback(
    async (song: Song) => {
      const requestId = ++playRequestIdRef.current;

      setError(null);
      setCurrentSongId(song.id);
      setCurrentTime(0);
      setDuration(song.duration ?? 0);

      // Links online do YouTube não são baixados; paramos o áudio local e abrimos no Modo Palco
      if (song.sourceType === 'youtube_link') {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = '';
        }
        revokeUrl();
        setIsLoading(false);
        setIsPlaying(false);
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;

      setIsLoading(true);
      try {
        const blob = await getAudioBlob(song.id);
        // Evita race condition se o usuário trocou de música enquanto o blob carregava
        if (requestId !== playRequestIdRef.current) return;

        if (!blob) {
          audio.pause();
          audio.src = '';
          revokeUrl();
          setError('Arquivo de áudio não encontrado neste aparelho. Reimporte o WAV.');
          setIsLoading(false);
          setIsPlaying(false);
          return;
        }

        revokeUrl();
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        audio.src = url;
        audio.currentTime = 0;
        await audio.play();
        if (requestId !== playRequestIdRef.current) return;

        setIsPlaying(true);

        if ('mediaSession' in navigator) {
          const blk = blocks.find((b) => b.id === song.blockId);
          navigator.mediaSession.metadata = new MediaMetadata({
            title: song.title,
            artist: song.artist || blk?.name || 'Palco5',
            album: blk ? `${blk.name}${song.key ? ` · Tom ${song.key}` : ''}` : 'Palco5',
          });
        }
      } catch (err) {
        if (requestId !== playRequestIdRef.current) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Toque no botão Play para liberar o áudio neste navegador.'
            : 'Não foi possível reproduzir este arquivo de áudio.';
        setError(msg);
        setIsPlaying(false);
      } finally {
        if (requestId === playRequestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [blocks, revokeUrl],
  );

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!currentSong) return;
    if (currentSong.sourceType === 'youtube_link') return;

    if (!audio || !audio.src) {
      await playSong(currentSong);
      return;
    }

    if (audio.paused) {
      try {
        await audio.play();
        setError(null);
      } catch {
        setError('Toque novamente para iniciar o áudio.');
      }
    } else {
      audio.pause();
    }
  }, [currentSong, playSong]);

  const stop = useCallback(() => {
    playRequestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    revokeUrl();
    setIsPlaying(false);
    setIsLoading(false);
    setCurrentTime(0);
    setDuration(0);
    setCurrentSongId(null);
    setError(null);
  }, [revokeUrl]);

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(seconds)) return;
      const maxDuration =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
      const clamped =
        maxDuration > 0 ? Math.max(0, Math.min(seconds, maxDuration)) : Math.max(0, seconds);
      audio.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [duration],
  );

  const seekRelative = useCallback(
    (deltaSeconds: number) => {
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(deltaSeconds)) return;
      const baseTime = Number.isFinite(audio.currentTime) ? audio.currentTime : currentTime;
      seek(baseTime + deltaSeconds);
    },
    [currentTime, seek],
  );

  const playNext = useCallback(() => {
    if (nextSong) void playSong(nextSong);
  }, [nextSong, playSong]);

  const playPrev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3 && currentSong?.sourceType === 'local') {
      seek(0);
      return;
    }
    if (prevSong) void playSong(prevSong);
  }, [prevSong, currentSong, playSong, seek]);

  const toggleWakeLock = useCallback(async () => {
    if (!('wakeLock' in navigator)) {
      setError('Manter tela acesa não é suportado neste navegador.');
      return;
    }
    if (wakeLockRef.current || wakeLockWantedRef.current) {
      wakeLockWantedRef.current = false;
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Ignora
        }
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
      return;
    }
    wakeLockWantedRef.current = true;
    const ok = await requestWakeLockSentinel();
    if (!ok) {
      wakeLockWantedRef.current = false;
      setError('Não foi possível manter a tela acesa agora.');
    }
  }, [requestWakeLockSentinel]);

  // Mantém referências estáveis para listeners do elemento <audio>
  const playNextRef = useRef(playNext);
  const playPrevRef = useRef(playPrev);
  useEffect(() => {
    playNextRef.current = playNext;
    playPrevRef.current = playPrev;
  }, [playNext, playPrev]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTime = () => setCurrentTime(audio.currentTime);
    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      if (autoAdvanceRef.current) {
        playNextRef.current();
      }
    };
    const onError = () => {
      if (audio.src) {
        setError('Erro ao reproduzir a faixa.');
        setIsPlaying(false);
        setIsLoading(false);
      }
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('durationchange', onLoaded);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => {
          void audio.play().catch(() => {
            setError('Toque no botão Play para retomar o áudio.');
          });
        });
        navigator.mediaSession.setActionHandler('pause', () => audio.pause());
        navigator.mediaSession.setActionHandler('previoustrack', () => playPrevRef.current());
        navigator.mediaSession.setActionHandler('nexttrack', () => playNextRef.current());
      } catch {
        // Ignora se ação não suportada
      }
    }

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('durationchange', onLoaded);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      revokeUrl();
      wakeLockWantedRef.current = false;
      if (wakeLockRef.current) {
        void wakeLockRef.current.release();
      }
    };
  }, [revokeUrl]);

  const state: PlayerState = {
    currentSong,
    currentBlock,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    error,
    autoAdvance,
    wakeLockActive,
    hasPrev:
      Boolean(prevSong) || (currentSong?.sourceType === 'local' && currentTime > 3),
    hasNext: Boolean(nextSong),
    nextSong,
    songIndexInBlock,
    blockSongCount: blockSongs.length,
  };

  return {
    state,
    playSong,
    togglePlay,
    stop,
    seek,
    seekRelative,
    playNext,
    playPrev,
    toggleAutoAdvance: () => setAutoAdvance((prev) => !prev),
    toggleWakeLock,
  };
}
