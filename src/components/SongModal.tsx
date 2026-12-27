import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  HardDrive,
  Link2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
  createId,
  extractYouTubeVideoId,
  formatBytes,
  formatDuration,
  formatSampleRate,
} from '../utils/format';
import { parseAudioHeader, probeAudioDuration } from '../utils/wavParser';

export const NEW_BLOCK_SENTINEL = '__NEW_BLOCK__';

export interface BatchAudioItem {
  tempId: string;
  file: File;
  title: string;
  artist: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  duration?: number;
  specs?: AudioSpecs;
}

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
  onSaveBatch: (payload: {
    targetBlockId: string;
    items: BatchAudioItem[];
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
  onSaveBatch,
  onDelete,
  onClose,
}: SongModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const addMoreInputRef = useRef<HTMLInputElement | null>(null);
  const isEditing = Boolean(initialSong);

  const [sourceType, setSourceType] = useState<SongSourceType>(
    initialSong?.sourceType ?? 'local',
  );
  const [blockId, setBlockId] = useState<string>(
    initialSong?.blockId ?? (defaultBlockId || NEW_BLOCK_SENTINEL),
  );
  const [title, setTitle] = useState(initialSong?.title ?? '');
  const [artist, setArtist] = useState(initialSong?.artist ?? '');
  const [key, setKey] = useState(initialSong?.key ?? '');
  const [bpm, setBpm] = useState(initialSong?.bpm ? String(initialSong.bpm) : '');
  const [notes, setNotes] = useState(initialSong?.notes ?? '');
  const [youtubeUrl, setYoutubeUrl] = useState(initialSong?.youtubeUrl ?? '');

  // Single file state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState(initialSong?.fileName ?? '');
  const [fileSize, setFileSize] = useState<number | undefined>(initialSong?.fileSize);
  const [mimeType, setMimeType] = useState<string | undefined>(initialSong?.mimeType);
  const [duration, setDuration] = useState<number | undefined>(initialSong?.duration);
  const [specs, setSpecs] = useState<AudioSpecs | undefined>(initialSong?.specs);

  // Batch (multi-audio) state for adding new local songs
  const [batchItems, setBatchItems] = useState<BatchAudioItem[]>([]);
  const isBatchMode = !isEditing && sourceType === 'local' && batchItems.length > 1;

  const [isParsing, setIsParsing] = useState(false);
  const [parsingCount, setParsingCount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const countInBlock = (targetBlockId: string) =>
    songs.filter((s) => s.blockId === targetBlockId && s.id !== initialSong?.id).length;

  const isCreatingNewBlock = blockId === NEW_BLOCK_SENTINEL || blocks.length === 0;
  const targetBlockCount = isCreatingNewBlock ? 0 : countInBlock(blockId);
  const targetBlockFull = !isCreatingNewBlock && targetBlockCount >= MAX_SONGS_PER_BLOCK;

  // Calcula em qual bloco/slot cada faixa do lote cairá (respeitando 5/bloco)
  const batchPlan = useMemo(() => {
    if (!isBatchMode) return { allocations: [] as Array<{ blockLabel: string; slotLabel: string; isNew: boolean }>, newBlocksNeeded: 0, totalBytes: 0 };

    const allocations: Array<{ blockLabel: string; slotLabel: string; isNew: boolean }> = [];
    const baseBlockIdx = isCreatingNewBlock
      ? -1
      : blocks.findIndex((b) => b.id === blockId);
    const existingCount = isCreatingNewBlock
      ? 0
      : songs.filter((s) => s.blockId === blockId && s.id !== initialSong?.id).length;

    let currentNewOffset = 0;
    let currentInBucket = isCreatingNewBlock || existingCount >= MAX_SONGS_PER_BLOCK ? 0 : existingCount;
    let usingNewBucket = isCreatingNewBlock || existingCount >= MAX_SONGS_PER_BLOCK;
    if (usingNewBucket) currentNewOffset = 1;

    for (let i = 0; i < batchItems.length; i++) {
      if (currentInBucket >= MAX_SONGS_PER_BLOCK) {
        usingNewBucket = true;
        currentNewOffset += 1;
        currentInBucket = 0;
      }

      const slotNumber = currentInBucket + 1;
      if (usingNewBucket) {
        const nextNum = blocks.length + currentNewOffset;
        allocations.push({
          blockLabel: `Novo Bloco ${nextNum}`,
          slotLabel: `${slotNumber}/${MAX_SONGS_PER_BLOCK}`,
          isNew: true,
        });
      } else {
        allocations.push({
          blockLabel: `Bloco ${baseBlockIdx + 1}`,
          slotLabel: `${slotNumber}/${MAX_SONGS_PER_BLOCK}`,
          isNew: false,
        });
      }
      currentInBucket += 1;
    }

    const totalBytes = batchItems.reduce((sum, item) => sum + item.fileSize, 0);
    return { allocations, newBlocksNeeded: currentNewOffset, totalBytes };
  }, [batchItems, blockId, blocks, initialSong?.id, isBatchMode, isCreatingNewBlock, songs]);

  const parseFileToBatchItem = async (file: File): Promise<BatchAudioItem> => {
    const parsed = await parseAudioHeader(file, file.name);
    let resolvedDuration = parsed.duration;
    if (!resolvedDuration) {
      resolvedDuration = await probeAudioDuration(file);
    }
    const cleaned = cleanFileTitle(file.name);
    return {
      tempId: createId('tmp'),
      file,
      title: cleaned.title,
      artist: cleaned.artist,
      fileName: file.name,
      mimeType: file.type || (parsed.isWav ? 'audio/wav' : 'audio/mpeg'),
      fileSize: file.size,
      duration: resolvedDuration,
      specs: parsed.specs,
    };
  };

  const applySingleItem = (item: BatchAudioItem, forceFillMeta = false) => {
    setSelectedFile(item.file);
    setFileName(item.fileName);
    setFileSize(item.fileSize);
    setMimeType(item.mimeType);
    setDuration(item.duration);
    setSpecs(item.specs);
    if (forceFillMeta || !title.trim()) {
      setTitle(item.title);
      if ((forceFillMeta || !artist.trim()) && item.artist) {
        setArtist(item.artist);
      }
    }
  };

  const handleFilesSelected = async (
    e: ChangeEvent<HTMLInputElement>,
    append = false,
  ) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setError(null);
    setIsParsing(true);
    setParsingCount(files.length);
    try {
      const parsedItems: BatchAudioItem[] = [];
      for (const file of files) {
        parsedItems.push(await parseFileToBatchItem(file));
      }

      if (isEditing) {
        applySingleItem(parsedItems[0]);
        return;
      }

      if (append) {
        setBatchItems((prev) => {
          const next = [...prev, ...parsedItems];
          if (next.length === 1) {
            applySingleItem(next[0]);
          }
          return next;
        });
      } else {
        setBatchItems(parsedItems);
        if (parsedItems.length === 1) {
          applySingleItem(parsedItems[0], true);
        } else {
          setSelectedFile(null);
        }
      }
    } catch {
      setError('Não foi possível ler um ou mais arquivos selecionados.');
    } finally {
      setIsParsing(false);
      setParsingCount(0);
    }
  };

  const handleRemoveBatchItem = (tempId: string) => {
    setBatchItems((prev) => {
      const next = prev.filter((item) => item.tempId !== tempId);
      if (next.length === 1) {
        applySingleItem(next[0], true);
      } else if (next.length === 0) {
        setSelectedFile(null);
        setFileName('');
        setFileSize(undefined);
        setMimeType(undefined);
        setDuration(undefined);
        setSpecs(undefined);
      }
      return next;
    });
  };

  const handleUpdateBatchTitle = (tempId: string, nextTitle: string) => {
    setBatchItems((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, title: nextTitle } : item)),
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isBatchMode) {
      const invalid = batchItems.find((item) => !item.title.trim());
      if (invalid) {
        setError('Todas as músicas selecionadas precisam de um título.');
        return;
      }
      setIsSaving(true);
      try {
        await onSaveBatch({
          targetBlockId: isCreatingNewBlock ? NEW_BLOCK_SENTINEL : blockId,
          items: batchItems.map((item) => ({ ...item, title: item.title.trim() })),
        });
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Erro ao importar os áudios. Verifique o espaço disponível no celular.';
        setError(msg);
        setIsSaving(false);
      }
      return;
    }

    if (!title.trim()) {
      setError('Informe o nome da música.');
      return;
    }

    if (sourceType === 'local' && !initialSong && !selectedFile) {
      setError('Selecione um ou mais arquivos de áudio (.wav ou outro formato) do seu celular.');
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
        createNewBlockIfFull: isCreatingNewBlock || targetBlockFull,
        song: {
          blockId: isCreatingNewBlock ? '' : blockId,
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
            {isEditing
              ? 'Editar música'
              : isBatchMode
                ? `Importar ${batchItems.length} áudios`
                : 'Adicionar música'}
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
                multiple={!isEditing}
                accept=".wav,audio/wav,audio/x-wav,audio/wave,audio/flac,audio/mpeg,audio/mp4,audio/ogg,audio/*"
                onChange={(e) => void handleFilesSelected(e, false)}
                style={{ display: 'none' }}
                id="audio-file-input"
              />
              <input
                ref={addMoreInputRef}
                type="file"
                multiple
                accept=".wav,audio/wav,audio/x-wav,audio/wave,audio/flac,audio/mpeg,audio/mp4,audio/ogg,audio/*"
                onChange={(e) => void handleFilesSelected(e, true)}
                style={{ display: 'none' }}
                id="audio-file-input-more"
              />

              {isBatchMode ? (
                <div className="batch-container">
                  <div className="batch-header">
                    <div>
                      <strong>{batchItems.length} arquivos prontos</strong>
                      <span className="helper-text" style={{ marginLeft: 8 }}>
                        {formatBytes(batchPlan.totalBytes)}
                      </span>
                    </div>
                    <div className="batch-header-actions">
                      <button
                        type="button"
                        className="batch-link-btn"
                        onClick={() => addMoreInputRef.current?.click()}
                        disabled={isParsing || isSaving}
                      >
                        <Plus size={13} />
                        <span>Mais</span>
                      </button>
                      <button
                        type="button"
                        className="batch-link-btn"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isParsing || isSaving}
                      >
                        <span>Trocar</span>
                      </button>
                    </div>
                  </div>

                  <div className="batch-list">
                    {batchItems.map((item, idx) => {
                      const alloc = batchPlan.allocations[idx];
                      return (
                        <div key={item.tempId} className="batch-item">
                          <div className="batch-item-top">
                            <span className={`chip ${alloc?.isNew ? 'chip-online' : 'chip-wav'}`}>
                              {alloc?.blockLabel} · {alloc?.slotLabel}
                            </span>
                            <button
                              type="button"
                              className="btn-icon-sm"
                              style={{ width: 26, height: 26 }}
                              onClick={() => handleRemoveBatchItem(item.tempId)}
                              aria-label={`Remover ${item.title}`}
                            >
                              <X size={14} />
                            </button>
                          </div>
                          <input
                            type="text"
                            className="form-input batch-title-input"
                            value={item.title}
                            onChange={(e) => handleUpdateBatchTitle(item.tempId, e.target.value)}
                            placeholder="Nome da música"
                            aria-label={`Título da faixa ${idx + 1}`}
                          />
                          <span className="helper-text batch-meta">
                            {[
                              item.artist,
                              item.specs?.codec,
                              formatSampleRate(item.specs?.sampleRate),
                              item.duration ? formatDuration(item.duration) : '',
                              formatBytes(item.fileSize),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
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
                      <span className="helper-text">
                        {isEditing
                          ? 'Toque para trocar o arquivo'
                          : 'Toque para trocar ou selecionar vários arquivos'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload size={24} color="var(--accent-bright)" />
                      <strong style={{ fontSize: '0.9rem' }}>
                        {isParsing
                          ? `Analisando ${parsingCount} arquivo(s)...`
                          : isEditing
                            ? 'Importar arquivo .WAV do celular'
                            : 'Selecionar 1 ou vários áudios'}
                      </strong>
                      <span className="helper-text">
                        Aceita .WAV, .FLAC, .M4A, .MP3 e .OGG · Salvo 100% offline
                      </span>
                    </>
                  )}
                </button>
              )}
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
              Bloco inicial (máx. {MAX_SONGS_PER_BLOCK} músicas por bloco)
            </label>
            <select
              id="song-block-select"
              className="form-select"
              value={isCreatingNewBlock ? NEW_BLOCK_SENTINEL : blockId}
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
              {!isEditing && (
                <option value={NEW_BLOCK_SENTINEL}>
                  {`+ Criar novo bloco (Bloco ${blocks.length + 1} — Repertório)`}
                </option>
              )}
            </select>

            {isBatchMode && batchPlan.newBlocksNeeded > 0 && (
              <div className="info-box">
                Respeitando o limite de 5 músicas por bloco,{' '}
                <strong>
                  {batchPlan.newBlocksNeeded} novo{batchPlan.newBlocksNeeded === 1 ? '' : 's'} bloco
                  {batchPlan.newBlocksNeeded === 1 ? '' : 's'}
                </strong>{' '}
                será criado automaticamente ao salvar.
              </div>
            )}

            {!isBatchMode && (isCreatingNewBlock || targetBlockFull) && (
              <div className="info-box">
                {isCreatingNewBlock ? (
                  <>
                    Um <strong>novo bloco</strong> será criado automaticamente somente quando você salvar esta música.
                  </>
                ) : (
                  <>
                    Este bloco já tem 5 músicas. Ao salvar, um <strong>novo bloco</strong> será criado automaticamente para esta faixa.
                  </>
                )}
              </div>
            )}
          </div>

          {!isBatchMode && (
            <>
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
            </>
          )}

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
              {isSaving
                ? 'Salvando...'
                : isEditing
                  ? 'Salvar alterações'
                  : isBatchMode
                    ? `Importar ${batchItems.length} áudios`
                    : 'Adicionar ao bloco'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
