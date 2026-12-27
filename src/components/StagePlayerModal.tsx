import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ChevronDown,
  ExternalLink,
  ListMusic,
  MoveHorizontal,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Sun,
} from 'lucide-react';
import type { PlayerState } from '../hooks/useAudioPlayer';
import { MAX_SONGS_PER_BLOCK } from '../types/repertoire';
import {
  extractYouTubeVideoId,
  formatBytes,
  formatDuration,
  formatSampleRate,
} from '../utils/format';

interface StagePlayerModalProps {
  player: PlayerState;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onSeekRelative: (deltaSeconds: number) => void;
  onToggleAutoAdvance: () => void;
  onToggleWakeLock: () => void;
}

const SKIP_SECONDS = 10;

interface DragGestureState {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  width: number;
  lockedAxis: 'none' | 'horizontal' | 'vertical';
}

export function StagePlayerModal({
  player,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onSeekRelative,
  onToggleAutoAdvance,
  onToggleWakeLock,
}: StagePlayerModalProps) {
  const { currentSong, currentBlock } = player;
  const gestureRef = useRef<DragGestureState | null>(null);
  const [gesturePreviewTime, setGesturePreviewTime] = useState<number | null>(null);
  const [gestureDelta, setGestureDelta] = useState<number>(0);
  const [rangeScrubTime, setRangeScrubTime] = useState<number | null>(null);

  if (!currentSong) return null;

  const isOnline = currentSong.sourceType === 'youtube_link';
  const ytId = isOnline && currentSong.youtubeUrl ? extractYouTubeVideoId(currentSong.youtubeUrl) : null;
  const maxDuration = player.duration > 0 ? player.duration : 0;
  const displayTime =
    gesturePreviewTime !== null
      ? gesturePreviewTime
      : rangeScrubTime !== null
        ? rangeScrubTime
        : player.currentTime;
  const remaining = Math.max(0, maxDuration - displayTime);
  const progressPct = maxDuration > 0 ? Math.min(100, (displayTime / maxDuration) * 100) : 0;
  const isSeekingActive = gesturePreviewTime !== null || rangeScrubTime !== null;

  const canGestureSeek = !isOnline && maxDuration > 0;

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canGestureSeek) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, iframe')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: player.currentTime,
      width: Math.max(rect.width, 200),
      lockedAxis: 'none',
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = gestureRef.current;
    if (!state || state.pointerId !== e.pointerId || !canGestureSeek) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (state.lockedAxis === 'none') {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        state.lockedAxis = 'horizontal';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignora se navegador não permitir capture
        }
      } else {
        state.lockedAxis = 'vertical';
        return;
      }
    }

    if (state.lockedAxis !== 'horizontal') return;

    // Sensibilidade adaptada à duração da música para gestos suaves no celular
    const spanSeconds = Math.max(15, Math.min(150, maxDuration * 0.75));
    const delta = (dx / state.width) * spanSeconds;
    const targetTime = Math.max(0, Math.min(maxDuration, state.startTime + delta));
    const actualDelta = targetTime - state.startTime;

    setGesturePreviewTime(targetTime);
    setGestureDelta(actualDelta);
  };

  const finishGesture = (e: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const state = gestureRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const wasHorizontal = state.lockedAxis === 'horizontal';
    const targetTime = gesturePreviewTime;

    gestureRef.current = null;
    setGesturePreviewTime(null);
    setGestureDelta(0);

    if (wasHorizontal) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignora
      }
      if (commit && targetTime !== null) {
        onSeek(targetTime);
      }
    }
  };

  const commitRangeScrub = () => {
    if (rangeScrubTime !== null) {
      onSeek(rangeScrubTime);
      setRangeScrubTime(null);
    }
  };

  const formattedDelta =
    gestureDelta >= 0
      ? `+${Math.round(gestureDelta)}s`
      : `${Math.round(gestureDelta)}s`;

  return (
    <div className="stage-overlay" role="dialog" aria-modal="true" aria-label="Modo Palco">
      <header className="stage-top">
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Minimizar player">
          <ChevronDown size={22} />
        </button>

        <div className="stage-block-label">
          <div className="stage-block-kicker">
            Modo Palco · Música {player.songIndexInBlock + 1}/{Math.max(player.blockSongCount, 1)}
          </div>
          <div className="stage-block-name">{currentBlock?.name ?? 'Repertório'}</div>
        </div>

        <div style={{ width: 38 }} aria-hidden="true" />
      </header>

      <div
        className={`stage-center ${canGestureSeek ? 'is-gesture-zone' : ''} ${gesturePreviewTime !== null ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, true)}
        onPointerCancel={(e) => finishGesture(e, false)}
      >
        {gesturePreviewTime !== null && (
          <div className="stage-gesture-hud" role="status" aria-live="polite">
            <span className="stage-gesture-delta">{formattedDelta}</span>
            <span className="stage-gesture-time">
              {formatDuration(gesturePreviewTime)} / {formatDuration(maxDuration)}
            </span>
          </div>
        )}

        <div className="stage-slots-row" aria-label={`Posição ${player.songIndexInBlock + 1} de ${MAX_SONGS_PER_BLOCK}`}>
          {Array.from({ length: MAX_SONGS_PER_BLOCK }).map((_, idx) => {
            const cls =
              idx === player.songIndexInBlock
                ? 'is-current'
                : idx < player.songIndexInBlock
                  ? 'is-done'
                  : '';
            return <span key={idx} className={`stage-slot-pill ${cls}`} />;
          })}
        </div>

        <h1 className="stage-song-title">{currentSong.title}</h1>
        {currentSong.artist && <div className="stage-song-artist">{currentSong.artist}</div>}

        <div className="stage-badges">
          {currentSong.key && (
            <span className="stage-badge-big is-key">Tom {currentSong.key}</span>
          )}
          {currentSong.bpm && <span className="stage-badge-big">{currentSong.bpm} BPM</span>}
          {!isOnline && currentSong.specs?.codec && (
            <span className="stage-badge-big">
              {[
                currentSong.specs.codec,
                formatSampleRate(currentSong.specs.sampleRate),
                currentSong.fileSize ? formatBytes(currentSong.fileSize) : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>

        {isOnline && ytId && (
          <div className="youtube-embed-box">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0`}
              title={currentSong.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}

        {isOnline && currentSong.youtubeUrl && (
          <a
            href={currentSong.youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={15} />
            <span>Abrir no app do YouTube</span>
          </a>
        )}

        {currentSong.notes && (
          <div className="stage-notes-card">
            <div className="stage-notes-label">Notas de palco</div>
            <div>{currentSong.notes}</div>
          </div>
        )}

        {canGestureSeek && (
          <div className="stage-gesture-hint" aria-hidden="true">
            <MoveHorizontal size={13} />
            <span>Deslize para retroceder ou avançar o áudio</span>
          </div>
        )}

        {player.error && <div className="error-box" style={{ width: '100%' }}>{player.error}</div>}
      </div>

      {!isOnline ? (
        <>
          <div className="stage-scrubber">
            <input
              type="range"
              className={`range-slider ${isSeekingActive ? 'is-active' : ''}`}
              min={0}
              max={maxDuration || 1}
              step={0.1}
              value={Math.min(displayTime, maxDuration || 1)}
              style={{
                background: `linear-gradient(90deg, var(--accent-bright) 0%, var(--accent-bright) ${progressPct}%, hsla(40, 20%, 90%, 0.16) ${progressPct}%, hsla(40, 20%, 90%, 0.16) 100%)`,
              }}
              onInput={(e) => setRangeScrubTime(Number((e.target as HTMLInputElement).value))}
              onChange={(e) => setRangeScrubTime(Number(e.target.value))}
              onPointerUp={commitRangeScrub}
              onKeyUp={commitRangeScrub}
              onBlur={commitRangeScrub}
              aria-label="Posição da música"
            />
            <div className="stage-times">
              <span className={isSeekingActive ? 'is-scrubbing' : ''}>
                {formatDuration(displayTime)}
              </span>
              <span>-{formatDuration(remaining)}</span>
              <span>{formatDuration(maxDuration)}</span>
            </div>
          </div>

          <div className="stage-transport">
            <button
              type="button"
              className="transport-btn"
              onClick={onPrev}
              disabled={!player.hasPrev}
              aria-label="Música anterior"
            >
              <SkipBack size={22} fill="currentColor" />
            </button>

            <button
              type="button"
              className="transport-skip-btn"
              onClick={() => onSeekRelative(-SKIP_SECONDS)}
              disabled={!canGestureSeek}
              aria-label={`Retroceder ${SKIP_SECONDS} segundos`}
            >
              <RotateCcw size={20} />
              <span>-{SKIP_SECONDS}s</span>
            </button>

            <button
              type="button"
              className="transport-play"
              onClick={onTogglePlay}
              disabled={player.isLoading}
              aria-label={player.isPlaying ? 'Pausar' : 'Tocar'}
            >
              {player.isPlaying ? (
                <Pause size={34} fill="currentColor" />
              ) : (
                <Play size={34} fill="currentColor" style={{ marginLeft: 4 }} />
              )}
            </button>

            <button
              type="button"
              className="transport-skip-btn"
              onClick={() => onSeekRelative(SKIP_SECONDS)}
              disabled={!canGestureSeek}
              aria-label={`Avançar ${SKIP_SECONDS} segundos`}
            >
              <RotateCw size={20} />
              <span>+{SKIP_SECONDS}s</span>
            </button>

            <button
              type="button"
              className="transport-btn"
              onClick={onNext}
              disabled={!player.hasNext}
              aria-label="Próxima música"
            >
              <SkipForward size={22} fill="currentColor" />
            </button>
          </div>
        </>
      ) : (
        <div className="stage-transport stage-transport-online">
          <button
            type="button"
            className="transport-btn"
            onClick={onPrev}
            disabled={!player.hasPrev}
            aria-label="Música anterior"
          >
            <SkipBack size={24} fill="currentColor" />
          </button>
          <button
            type="button"
            className="transport-btn"
            onClick={onNext}
            disabled={!player.hasNext}
            aria-label="Próxima música"
          >
            <SkipForward size={24} fill="currentColor" />
          </button>
        </div>
      )}

      <div className="stage-toggles">
        <button
          type="button"
          className={`toggle-pill ${player.autoAdvance ? 'is-active' : ''}`}
          onClick={onToggleAutoAdvance}
        >
          <ListMusic size={14} />
          <span>{player.autoAdvance ? 'Auto-avanço: ON' : 'Parar no fim'}</span>
        </button>
        <button
          type="button"
          className={`toggle-pill ${player.wakeLockActive ? 'is-active' : ''}`}
          onClick={onToggleWakeLock}
        >
          <Sun size={14} />
          <span>{player.wakeLockActive ? 'Tela acesa: ON' : 'Manter tela'}</span>
        </button>
      </div>

      {player.nextSong && (
        <button type="button" className="stage-next-preview" onClick={onNext}>
          <div style={{ minWidth: 0, textAlign: 'left' }}>
            <div className="stage-next-label">A seguir</div>
            <div className="stage-next-title">
              {player.nextSong.title}
              {player.nextSong.key ? ` · Tom ${player.nextSong.key}` : ''}
            </div>
          </div>
          <SkipForward size={18} color="var(--accent-bright)" />
        </button>
      )}
    </div>
  );
}
