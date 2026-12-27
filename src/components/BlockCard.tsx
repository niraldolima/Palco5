import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  HardDrive,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { MAX_SONGS_PER_BLOCK, type Block, type Song } from '../types/repertoire';
import { formatDuration } from '../utils/format';

interface BlockCardProps {
  block: Block;
  blockIndex: number;
  totalBlocks: number;
  songs: Song[];
  currentSongId: string | null;
  isPlaying: boolean;
  onPlaySong: (song: Song) => void;
  onTogglePlay: () => void;
  onAddSong: (blockId: string) => void;
  onEditSong: (song: Song) => void;
  onMoveSongOrder: (song: Song, direction: 'up' | 'down') => void;
  onEditBlock: (block: Block) => void;
  onDeleteBlock: (block: Block) => void;
  onMoveBlockOrder: (block: Block, direction: 'up' | 'down') => void;
}

export function BlockCard({
  block,
  blockIndex,
  totalBlocks,
  songs,
  currentSongId,
  isPlaying,
  onPlaySong,
  onTogglePlay,
  onAddSong,
  onEditSong,
  onMoveSongOrder,
  onEditBlock,
  onDeleteBlock,
  onMoveBlockOrder,
}: BlockCardProps) {
  const isFull = songs.length >= MAX_SONGS_PER_BLOCK;
  const totalSeconds = songs.reduce((sum, s) => sum + (s.duration ?? 0), 0);
  const blockIsActive = songs.some((s) => s.id === currentSongId);

  return (
    <article
      className={`block-card ${blockIsActive ? 'is-playing' : ''}`}
      id={`block-card-${block.id}`}
    >
      <header className="block-header">
        <div className="block-header-main">
          <div className="block-meta-top">
            <span className="block-number">Bloco {String(blockIndex + 1).padStart(2, '0')}</span>
            <span className="block-category-tag">{block.category}</span>
          </div>
          <h2 className="block-title" onClick={() => onEditBlock(block)}>
            {block.name}
          </h2>
          {block.notes && <p className="block-notes">{block.notes}</p>}
        </div>

        <div className="block-header-actions">
          <button
            type="button"
            className="btn-icon-sm"
            onClick={() => onMoveBlockOrder(block, 'up')}
            disabled={blockIndex === 0}
            aria-label="Mover bloco para cima"
            title="Subir bloco"
          >
            <ArrowUp size={15} />
          </button>
          <button
            type="button"
            className="btn-icon-sm"
            onClick={() => onMoveBlockOrder(block, 'down')}
            disabled={blockIndex === totalBlocks - 1}
            aria-label="Mover bloco para baixo"
            title="Descer bloco"
          >
            <ArrowDown size={15} />
          </button>
          <button
            type="button"
            className="btn-icon-sm"
            onClick={() => onEditBlock(block)}
            aria-label="Editar bloco"
            title="Editar bloco"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="btn-icon-sm"
            onClick={() => onDeleteBlock(block)}
            aria-label="Excluir bloco"
            title="Excluir bloco"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </header>

      <div className="slot-bar-row">
        <div className="slot-dots" aria-label={`${songs.length} de ${MAX_SONGS_PER_BLOCK} músicas`}>
          {Array.from({ length: MAX_SONGS_PER_BLOCK }).map((_, idx) => {
            const filled = idx < songs.length;
            return (
              <span
                key={idx}
                className={`slot-dot ${filled ? (isFull ? 'is-full' : 'is-filled') : ''}`}
              />
            );
          })}
        </div>
        <div className={`slot-counter ${isFull ? 'is-complete' : ''}`}>
          <span>
            {songs.length}/{MAX_SONGS_PER_BLOCK}
            {isFull ? ' · Completo' : ''}
          </span>
          {totalSeconds > 0 && <span>· {formatDuration(totalSeconds)}</span>}
        </div>
      </div>

      {songs.length > 0 && (
        <div className="songs-list">
          {songs.map((song, idx) => {
            const isCurrent = song.id === currentSongId;
            const isOnline = song.sourceType === 'youtube_link';
            const codecLabel = song.specs?.codec || (isOnline ? 'YT Online' : 'WAV');

            return (
              <div
                key={song.id}
                className={`song-row ${isCurrent ? 'is-active' : ''}`}
                id={`song-row-${song.id}`}
              >
                <button
                  type="button"
                  className={`song-play-btn ${isOnline && !isCurrent ? 'is-online' : ''}`}
                  onClick={() => {
                    if (isCurrent && !isOnline) {
                      onTogglePlay();
                    } else {
                      onPlaySong(song);
                    }
                  }}
                  aria-label={isCurrent && isPlaying ? `Pausar ${song.title}` : `Tocar ${song.title}`}
                >
                  {isOnline ? (
                    <ExternalLink size={16} />
                  ) : isCurrent && isPlaying ? (
                    <Pause size={16} fill="currentColor" />
                  ) : (
                    <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />
                  )}
                </button>

                <div className="song-info" onClick={() => onEditSong(song)}>
                  <div className="song-title">
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.76rem',
                        color: 'var(--text-muted)',
                        marginRight: 6,
                      }}
                    >
                      {idx + 1}.
                    </span>
                    {song.title}
                  </div>
                  <div className="song-sub">
                    {song.artist && <span className="song-artist">{song.artist}</span>}
                    {song.key && <span className="chip chip-key">Tom {song.key}</span>}
                    {song.bpm && <span className="chip chip-muted">{song.bpm} BPM</span>}
                    <span className={`chip ${isOnline ? 'chip-online' : 'chip-wav'}`}>
                      {!isOnline && <HardDrive size={10} />}
                      {codecLabel}
                    </span>
                  </div>
                </div>

                <div className="song-trailing">
                  {!isOnline && song.duration ? (
                    <span className="song-duration">{formatDuration(song.duration)}</span>
                  ) : null}
                  {songs.length > 1 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                      <button
                        type="button"
                        className="btn-icon-sm"
                        style={{ width: 24, height: 20 }}
                        disabled={idx === 0}
                        onClick={() => onMoveSongOrder(song, 'up')}
                        aria-label="Subir música"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon-sm"
                        style={{ width: 24, height: 20 }}
                        disabled={idx === songs.length - 1}
                        onClick={() => onMoveSongOrder(song, 'down')}
                        aria-label="Descer música"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn-icon-sm"
                    onClick={() => onEditSong(song)}
                    aria-label={`Opções de ${song.title}`}
                  >
                    <MoreVertical size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <footer className="block-footer">
        {isFull ? (
          <div className="block-full-notice">
            <CheckCircle2 size={15} />
            <span>Bloco fechado (5/5)</span>
          </div>
        ) : (
          <button
            type="button"
            className="block-add-btn"
            onClick={() => onAddSong(block.id)}
            id={`add-song-block-${block.id}`}
          >
            <Plus size={15} />
            <span>Adicionar faixa(s) ({songs.length}/{MAX_SONGS_PER_BLOCK})</span>
          </button>
        )}

        {songs.length > 0 && (
          <button
            type="button"
            className="block-play-all"
            onClick={() => onPlaySong(songs[0])}
          >
            <Play size={13} fill="currentColor" />
            <span>Iniciar bloco</span>
          </button>
        )}
      </footer>
    </article>
  );
}
