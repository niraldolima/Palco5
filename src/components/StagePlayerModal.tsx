import {
  ChevronDown,
  ExternalLink,
  ListMusic,
  Pause,
  Play,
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
  onToggleAutoAdvance: () => void;
  onToggleWakeLock: () => void;
}

export function StagePlayerModal({
  player,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleAutoAdvance,
  onToggleWakeLock,
}: StagePlayerModalProps) {
  const { currentSong, currentBlock } = player;
  if (!currentSong) return null;

  const isOnline = currentSong.sourceType === 'youtube_link';
  const ytId = isOnline && currentSong.youtubeUrl ? extractYouTubeVideoId(currentSong.youtubeUrl) : null;
  const remaining = Math.max(0, player.duration - player.currentTime);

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

      <div className="stage-center">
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

        {player.error && <div className="error-box" style={{ width: '100%' }}>{player.error}</div>}
      </div>

      {!isOnline && (
        <>
          <div className="stage-scrubber">
            <input
              type="range"
              className="range-slider"
              min={0}
              max={player.duration || 1}
              step={0.1}
              value={Math.min(player.currentTime, player.duration || 1)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Posição da música"
            />
            <div className="stage-times">
              <span>{formatDuration(player.currentTime)}</span>
              <span>-{formatDuration(remaining)}</span>
              <span>{formatDuration(player.duration)}</span>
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
              <SkipBack size={26} fill="currentColor" />
            </button>

            <button
              type="button"
              className="transport-play"
              onClick={onTogglePlay}
              disabled={player.isLoading}
              aria-label={player.isPlaying ? 'Pausar' : 'Tocar'}
            >
              {player.isPlaying ? (
                <Pause size={36} fill="currentColor" />
              ) : (
                <Play size={36} fill="currentColor" style={{ marginLeft: 4 }} />
              )}
            </button>

            <button
              type="button"
              className="transport-btn"
              onClick={onNext}
              disabled={!player.hasNext}
              aria-label="Próxima música"
            >
              <SkipForward size={26} fill="currentColor" />
            </button>
          </div>
        </>
      )}

      <div className="stage-toggles">
        <button
          type="button"
          className={`toggle-pill ${player.autoAdvance ? 'is-active' : ''}`}
          onClick={onToggleAutoAdvance}
        >
          <ListMusic size={15} />
          <span>{player.autoAdvance ? 'Avançar automático: ON' : 'Parar ao fim da faixa'}</span>
        </button>
        <button
          type="button"
          className={`toggle-pill ${player.wakeLockActive ? 'is-active' : ''}`}
          onClick={onToggleWakeLock}
        >
          <Sun size={15} />
          <span>{player.wakeLockActive ? 'Tela sempre acesa: ON' : 'Manter tela acesa'}</span>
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
