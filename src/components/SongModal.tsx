import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, HardDrive, Link2, Trash2, Upload, X } from 'lucide-react';
import {
  MAX_SONGS_PER_BLOCK,
  MUSICAL_KEYS,
  type AudioSpecs,
  type Block,
  type Song,
  type SongSourceType,
} from '../types/repertoire';
import {
  cleanFileTitle,
  extractYouTubeVideoId,
  formatBytes,
  formatDuration,
  formatSampleRate,
} from '../utils/format';
import { parseAudioHeader, probeAudioDuration } from '../utils/wavParser';

interface SongModalProps {
  blocks: Block[];
  songs: Song[];
  initialSong: Song | null;
  defaultBlockId: string;
  onSave: (payload: {
    song: Omit<Song, 'id' | 'order' | 'createdAt'>;
    existingId?: string;
    audioBlob?: Blob;
    createNewBlockIfFull?: boolean;
  }) => Promise<void>;
  onDelete?: (song: Song) => void;
  onClose: () => void;
}

export function SongModal({
  blocks,
  songs,
  initialSong,
  defaultBlockId,
  onSave,
  onDelete,
  onClose,
}: SongModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceType, setSourceType] = useState<SongSourceType>(
    initialSong?.sourceType ?? 'local',
  );
  const [blockId, setBlockId] = useState<string>(initialSong?.blockId ?? defaultBlockId);
  const [title, setTitle] = useState(initialSong?.title ?? '');
  const [artist, setArtist] = useState(initialSong?.artist ?? '');
  const [key, setKey] = useState(initialSong?.key ?? '');
  const [bpm, setBpm] = useState(initialSong?.bpm ? String(initialSong.bpm) : '');
  const [notes, setNotes] = useState(initialSong?.notes ?? '');
  const [youtubeUrl, setYoutubeUrl] = useState(initialSong?.youtubeUrl ?? '');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState(initialSong?.fileName ?? '');
  const [fileSize, setFileSize] = useState<number | undefined>(initialSong?.fileSize);
  const [mimeType, setMimeType] = useState<string | undefined>(initialSong?.mimeType);
  const [duration, setDuration] = useState<number | undefined>(initialSong?.duration);
  const [specs, setSpecs] = useState<AudioSpecs | undefined>(initialSong?.specs);

  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const countInBlock = (targetBlockId: string) =>
    songs.filter((s) => s.blockId === targetBlockId && s.id !== initialSong?.id).length;

  const targetBlockCount = countInBlock(blockId);
  const targetBlockFull = targetBlockCount >= MAX_SONGS_PER_BLOCK;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setIsParsing(true);
    try {
      const parsed = await parseAudioHeader(file, file.name);
      let resolvedDuration = parsed.duration;
      if (!resolvedDuration) {
        resolvedDuration = await probeAudioDuration(file);
      }

      setSelectedFile(file);
      setFileName(file.name);
      setFileSize(file.size);
      setMimeType(file.type || (parsed.isWav ? 'audio/wav' : 'audio/mpeg'));
      setDuration(resolvedDuration);
      setSpecs(parsed.specs);

      if (!title.trim()) {
        const cleaned = cleanFileTitle(file.name);
        setTitle(cleaned.title);
        if (!artist.trim() && cleaned.artist) setArtist(cleaned.artist);
      }
    } catch {
      setError('Não foi possível ler o arquivo selecionado.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Informe o nome da música.');
      return;
    }

    if (sourceType === 'local' && !initialSong && !selectedFile) {
      setError('Selecione um arquivo de áudio (.wav ou outro formato) do seu celular.');
      return;
    }

    if (sourceType === 'youtube_link') {
      const id = extractYouTubeVideoId(youtubeUrl);
      if (!id) {
        setError('Informe um link válido do YouTube (ex.: https://youtu.be/... ou youtube.com/watch?v=...).');
        return;
      }
    }

    const parsedBpm = bpm.trim() ? Number(bpm) : undefined;
    if (parsedBpm !== undefined && (!Number.isFinite(parsedBpm) || parsedBpm < 30 || parsedBpm > 280)) {
      setError('Informe um BPM válido (entre 30 e 280).');
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        existingId: initialSong?.id,
        audioBlob: sourceType === 'local' ? (selectedFile ?? undefined) : undefined,
        createNewBlockIfFull: targetBlockFull,
        song: {
          blockId,
          title: title.trim(),
          artist: artist.trim(),
          key,
          bpm: parsedBpm ? Math.round(parsedBpm) : undefined,
          notes: notes.trim(),
          sourceType,
          fileName: sourceType === 'local' ? fileName : undefined,
          mimeType: sourceType === 'local' ? mimeType : undefined,
          fileSize: sourceType === 'local' ? fileSize : undefined,
          duration: sourceType === 'local' ? duration : undefined,
          specs: sourceType === 'local' ? specs : undefined,
          youtubeUrl: sourceType === 'youtube_link' ? youtubeUrl.trim() : undefined,
        },
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Erro ao salvar a música. Verifique o espaço disponível no celular.';
      setError(msg);
      setIsSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="song-modal-title"
      >
        <div className="modal-header">
          <h2 className="modal-title" id="song-modal-title">
            {initialSong ? 'Editar música' : 'Adicionar música'}
          </h2>
          <button type="button" className="btn-icon-sm" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div className="segmented" role="tablist" aria-label="Origem da música">
            <button
              type="button"
              role="tab"
              aria-selected={sourceType === 'local'}
              className={`segmented-btn ${sourceType === 'local' ? 'is-active' : ''}`}
              onClick={() => setSourceType('local')}
            >
              <HardDrive size={15} />
              <span>WAV / Arquivo local</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceType === 'youtube_link'}
              className={`segmented-btn ${sourceType === 'youtube_link' ? 'is-active' : ''}`}
              onClick={() => setSourceType('youtube_link')}
            >
              <Link2 size={15} />
              <span>Link YouTube</span>
            </button>
          </div>

          {sourceType === 'local' ? (
            <div className="form-group">
              <input
                ref={fileInputRef}
                type="file"
                accept=".wav,audio/wav,audio/x-wav,audio/wave,audio/flac,audio/mpeg,audio/mp4,audio/ogg,audio/*"
                onChange={handleFileChange}
                style={{ display: 'none' }}
                id="audio-file-input"
              />
              <button
                type="button"
                className={`file-drop ${fileName ? 'has-file' : ''}`}
                onClick={() => fileInputRef.current?.click()}
              >
                {fileName ? (
                  <>
                    <CheckCircle2 size={24} color="var(--success)" />
                    <strong style={{ fontSize: '0.88rem', wordBreak: 'break-word' }}>{fileName}</strong>
                    <span className="helper-text" style={{ color: 'var(--text-secondary)' }}>
                      {[
                        specs?.codec,
                        formatSampleRate(specs?.sampleRate),
                        specs?.channels === 2 ? 'Estéreo' : specs?.channels === 1 ? 'Mono' : '',
                        duration ? formatDuration(duration) : '',
                        fileSize ? formatBytes(fileSize) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <span className="helper-text">Toque para trocar o arquivo</span>
                  </>
                ) : (
                  <>
                    <Upload size={24} color="var(--accent-bright)" />
                    <strong style={{ fontSize: '0.9rem' }}>
                      {isParsing ? 'Analisando cabeçalho WAV...' : 'Importar arquivo .WAV do celular'}
                    </strong>
                    <span className="helper-text">
                      Também aceita .FLAC, .M4A, .MP3 e .OGG · Fica salvo offline
                    </span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label" htmlFor="yt-url-input">
                Link oficial do YouTube (somente online)
              </label>
              <input
                id="yt-url-input"
                className="form-input"
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
              />
              <p className="helper-text">
                O Palco5 não baixa arquivos do YouTube; o link abre no player incorporado quando houver internet.
              </p>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="song-block-select">
              Bloco (máx. {MAX_SONGS_PER_BLOCK} músicas por bloco)
            </label>
            <select
              id="song-block-select"
              className="form-select"
              value={blockId}
              onChange={(e) => setBlockId(e.target.value)}
            >
              {blocks.map((blk, i) => {
                const count = countInBlock(blk.id);
                const full = count >= MAX_SONGS_PER_BLOCK;
                return (
                  <option key={blk.id} value={blk.id}>
                    {`Bloco ${i + 1}: ${blk.name} (${count}/${MAX_SONGS_PER_BLOCK}${full ? ' · Cheio' : ''})`}
                  </option>
                );
              })}
            </select>
            {targetBlockFull && (
              <div className="info-box">
                Este bloco já tem 5 músicas. Ao salvar, um <strong>novo bloco</strong> será criado automaticamente para esta faixa.
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="song-title-input">
              Nome da música
            </label>
            <input
              id="song-title-input"
              className="form-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Evidências (Karaokê)"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="song-artist-input">
              Artista (opcional)
            </label>
            <input
              id="song-artist-input"
              className="form-input"
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Ex.: Chitãozinho & Xororó"
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="song-key-select">
                Tom
              </label>
              <select
                id="song-key-select"
                className="form-select"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              >
                <option value="">Sem tom</option>
                {MUSICAL_KEYS.filter(Boolean).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="song-bpm-input">
                BPM
              </label>
              <input
                id="song-bpm-input"
                className="form-input"
                type="number"
                inputMode="numeric"
                min={30}
                max={280}
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                placeholder="Ex.: 92"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="song-notes-input">
              Notas de palco (opcional)
            </label>
            <textarea
              id="song-notes-input"
              className="form-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Contagem de 4 tempos antes do vocal entrar"
            />
          </div>

          {error && <div className="error-box">{error}</div>}

          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            {initialSong && onDelete && (
              <button
                type="button"
                className="btn-danger"
                style={{ height: 46, padding: '0 14px' }}
                onClick={() => onDelete(initialSong)}
                aria-label="Excluir música"
              >
                <Trash2 size={18} />
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              style={{ flex: 1, height: 46 }}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-primary"
              style={{ flex: 2, height: 46 }}
              disabled={isSaving || isParsing}
            >
              {isSaving ? 'Salvando...' : initialSong ? 'Salvar alterações' : 'Adicionar ao bloco'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
