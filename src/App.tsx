import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  HardDrive,
  Layers,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { BlockCard } from './components/BlockCard';
import { BlockModal } from './components/BlockModal';
import { SettingsView } from './components/SettingsView';
import {
  NEW_BLOCK_SENTINEL,
  SongModal,
  type BatchAudioItem,
} from './components/SongModal';
import { StagePlayerModal } from './components/StagePlayerModal';
import {
  buildBackupJson,
  deleteAudioBlob,
  deleteBlockCascade,
  deleteSong,
  getStorageStats,
  loadAllData,
  parseBackupJson,
  requestPersistentStorage,
  saveBatch,
  saveBlock,
  saveBlocksBulk,
  saveSong,
  saveSongsBulk,
} from './db/storage';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import {
  MAX_SONGS_PER_BLOCK,
  type Block,
  type Song,
  type StorageStats,
} from './types/repertoire';
import { createId, formatBytes, formatDuration } from './utils/format';
import { synthesizeDemoWav } from './utils/wavParser';

type ActiveTab = 'blocks' | 'settings';

export function App() {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('blocks');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [storageStats, setStorageStats] = useState<StorageStats>({
    usageBytes: 0,
    quotaBytes: 0,
    localAudioBytes: 0,
    localSongCount: 0,
    isPersisted: false,
  });

  // Modais
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<Block | null>(null);
  const [songModalOpen, setSongModalOpen] = useState(false);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [targetBlockId, setTargetBlockId] = useState<string>('');
  const [stageOpen, setStageOpen] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const player = useAudioPlayer({ blocks, songs });

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshStats = useCallback(async (currentSongs: Song[]) => {
    const stats = await getStorageStats(currentSongs);
    setStorageStats(stats);
  }, []);

  useEffect(() => {
    loadAllData()
      .then((data) => {
        setBlocks(data.blocks);
        setSongs(data.songs);
        void refreshStats(data.songs);
      })
      .catch(() => showToast('Erro ao carregar banco local offline.'))
      .finally(() => setIsLoaded(true));
  }, [refreshStats, showToast]);

  const songsByBlock = useMemo(() => {
    const map = new Map<string, Song[]>();
    for (const blk of blocks) map.set(blk.id, []);
    for (const song of songs) {
      const list = map.get(song.blockId);
      if (list) list.push(song);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
    }
    return map;
  }, [blocks, songs]);

  const filteredBlocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return blocks;
    return blocks.filter((blk) => {
      if (
        blk.name.toLowerCase().includes(q) ||
        blk.category.toLowerCase().includes(q) ||
        blk.notes.toLowerCase().includes(q)
      ) {
        return true;
      }
      const list = songsByBlock.get(blk.id) ?? [];
      return list.some(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          s.key.toLowerCase().includes(q),
      );
    });
  }, [blocks, search, songsByBlock]);

  // Handlers de Blocos
  const openCreateBlock = () => {
    setEditingBlock(null);
    setBlockModalOpen(true);
  };

  const handleSaveBlock = async (data: { name: string; category: string; notes: string }) => {
    if (editingBlock) {
      const updated: Block = { ...editingBlock, ...data };
      await saveBlock(updated);
      setBlocks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      showToast('Bloco atualizado.');
    } else {
      const newBlock: Block = {
        id: createId('blk'),
        name: data.name,
        category: data.category,
        notes: data.notes,
        order: blocks.length,
        createdAt: Date.now(),
      };
      await saveBlock(newBlock);
      setBlocks((prev) => [...prev, newBlock]);
      showToast(`"${newBlock.name}" criado.`);
    }
    setBlockModalOpen(false);
    setEditingBlock(null);
  };

  const handleDeleteBlock = async (block: Block) => {
    const blockSongs = songsByBlock.get(block.id) ?? [];
    const confirmMsg =
      blockSongs.length > 0
        ? `Excluir "${block.name}" e as ${blockSongs.length} música(s) dentro dele?`
        : `Excluir o bloco "${block.name}"?`;
    if (!window.confirm(confirmMsg)) return;

    if (player.state.currentBlock?.id === block.id) {
      player.stop();
      setStageOpen(false);
    }

    await deleteBlockCascade(
      block.id,
      blockSongs.map((s) => s.id),
    );
    const remainingBlocks = blocks
      .filter((b) => b.id !== block.id)
      .map((b, idx) => ({ ...b, order: idx }));
    const remainingSongs = songs.filter((s) => s.blockId !== block.id);
    await saveBlocksBulk(remainingBlocks);
    setBlocks(remainingBlocks);
    setSongs(remainingSongs);
    void refreshStats(remainingSongs);
    showToast('Bloco excluído.');
  };

  const handleMoveBlockOrder = async (block: Block, direction: 'up' | 'down') => {
    const idx = blocks.findIndex((b) => b.id === block.id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= blocks.length) return;

    const copy = [...blocks];
    [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
    const normalized = copy.map((b, i) => ({ ...b, order: i }));
    await saveBlocksBulk(normalized);
    setBlocks(normalized);
  };

  // Handlers de Músicas
  const openAddSong = (blockId: string) => {
    let destId = blockId;
    if (!destId) {
      const openBlock = blocks.find(
        (b) => (songsByBlock.get(b.id)?.length ?? 0) < MAX_SONGS_PER_BLOCK,
      );
      destId = openBlock ? openBlock.id : NEW_BLOCK_SENTINEL;
    }
    setEditingSong(null);
    setTargetBlockId(destId);
    setSongModalOpen(true);
  };

  const handleSaveSong = async (payload: {
    song: Omit<Song, 'id' | 'order' | 'createdAt'>;
    existingId?: string;
    audioBlob?: Blob;
    createNewBlockIfFull?: boolean;
  }) => {
    let destinationBlockId = payload.song.blockId;
    let nextBlocks = [...blocks];
    let createdNewBlock = false;

    if (
      payload.createNewBlockIfFull ||
      !destinationBlockId ||
      destinationBlockId === NEW_BLOCK_SENTINEL
    ) {
      const newBlock: Block = {
        id: createId('blk'),
        name: `Bloco ${blocks.length + 1} — Repertório`,
        category: 'Eclético',
        notes: '',
        order: blocks.length,
        createdAt: Date.now(),
      };
      await saveBlock(newBlock);
      nextBlocks = [...blocks, newBlock];
      destinationBlockId = newBlock.id;
      createdNewBlock = true;
    }

    const destSongs = songs.filter(
      (s) => s.blockId === destinationBlockId && s.id !== payload.existingId,
    );

    if (payload.existingId) {
      const prev = songs.find((s) => s.id === payload.existingId);
      if (!prev) return;
      const movedBlock = prev.blockId !== destinationBlockId;
      const switchedToOnline =
        prev.sourceType === 'local' && payload.song.sourceType === 'youtube_link';

      const updated: Song = {
        ...prev,
        ...payload.song,
        blockId: destinationBlockId,
        order: movedBlock ? destSongs.length : prev.order,
      };
      await saveSong(updated, payload.audioBlob);

      if (switchedToOnline) {
        await deleteAudioBlob(updated.id);
        if (player.state.currentSong?.id === updated.id) {
          player.stop();
          setStageOpen(false);
        }
      }

      let nextSongs = songs.map((s) => (s.id === updated.id ? updated : s));
      if (movedBlock) {
        const originReindexed = nextSongs
          .filter((s) => s.blockId === prev.blockId)
          .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
          .map((s, i) => ({ ...s, order: i }));
        if (originReindexed.length > 0) {
          await saveSongsBulk(originReindexed);
          const reindexMap = new Map(originReindexed.map((s) => [s.id, s]));
          nextSongs = nextSongs.map((s) => reindexMap.get(s.id) ?? s);
        }
      }

      setBlocks(nextBlocks);
      setSongs(nextSongs);
      void refreshStats(nextSongs);
      showToast(
        movedBlock && createdNewBlock
          ? 'Movida para novo bloco criado!'
          : 'Música atualizada.',
      );
    } else {
      const newSong: Song = {
        ...payload.song,
        id: createId('sng'),
        blockId: destinationBlockId,
        order: destSongs.length,
        createdAt: Date.now(),
      };
      await saveSong(newSong, payload.audioBlob);
      const nextSongs = [...songs, newSong];
      setBlocks(nextBlocks);
      setSongs(nextSongs);
      void refreshStats(nextSongs);
      showToast(
        createdNewBlock
          ? `Novo bloco criado e "${newSong.title}" adicionada!`
          : `"${newSong.title}" adicionada.`,
      );
    }

    setSongModalOpen(false);
    setEditingSong(null);
  };

  const handleSaveSongsBatch = async (payload: {
    targetBlockId: string;
    items: BatchAudioItem[];
  }) => {
    const newBlocks: Block[] = [];
    const entries: Array<{ song: Song; audioBlob: Blob }> = [];
    const workingBlocks = [...blocks];

    let activeBlockId =
      payload.targetBlockId !== NEW_BLOCK_SENTINEL &&
      workingBlocks.some((b) => b.id === payload.targetBlockId)
        ? payload.targetBlockId
        : '';

    let currentCount = activeBlockId
      ? songs.filter((s) => s.blockId === activeBlockId).length
      : MAX_SONGS_PER_BLOCK;

    const now = Date.now();
    for (let i = 0; i < payload.items.length; i++) {
      const item = payload.items[i];

      if (!activeBlockId || currentCount >= MAX_SONGS_PER_BLOCK) {
        const blk: Block = {
          id: createId('blk'),
          name: `Bloco ${workingBlocks.length + 1} — Repertório`,
          category: 'Eclético',
          notes: '',
          order: workingBlocks.length,
          createdAt: now + newBlocks.length,
        };
        workingBlocks.push(blk);
        newBlocks.push(blk);
        activeBlockId = blk.id;
        currentCount = 0;
      }

      const newSong: Song = {
        id: createId('sng'),
        blockId: activeBlockId,
        order: currentCount,
        title: item.title,
        artist: item.artist,
        key: '',
        notes: '',
        sourceType: 'local',
        fileName: item.fileName,
        mimeType: item.mimeType,
        fileSize: item.fileSize,
        duration: item.duration,
        specs: item.specs,
        createdAt: now + i,
      };
      entries.push({ song: newSong, audioBlob: item.file });
      currentCount += 1;
    }

    await saveBatch(newBlocks, entries);

    const createdSongs = entries.map((e) => e.song);
    const nextSongs = [...songs, ...createdSongs];
    setBlocks(workingBlocks);
    setSongs(nextSongs);
    void refreshStats(nextSongs);
    setSongModalOpen(false);
    setEditingSong(null);

    showToast(
      newBlocks.length > 0
        ? `${createdSongs.length} músicas importadas (${newBlocks.length} novo${newBlocks.length === 1 ? '' : 's'} bloco${newBlocks.length === 1 ? '' : 's'})!`
        : `${createdSongs.length} músicas importadas no bloco!`,
    );
  };

  const handleDeleteSong = async (song: Song) => {
    if (!window.confirm(`Remover "${song.title}" do bloco?`)) return;
    if (player.state.currentSong?.id === song.id) {
      player.stop();
      setStageOpen(false);
    }
    await deleteSong(song.id);
    const remaining = songs
      .filter((s) => s.id !== song.id)
      .map((s) => s);
    // Reindexa apenas o bloco afetado
    const inBlock = remaining
      .filter((s) => s.blockId === song.blockId)
      .sort((a, b) => a.order - b.order)
      .map((s, i) => ({ ...s, order: i }));
    await saveSongsBulk(inBlock);
    const merged = remaining.map((s) => inBlock.find((x) => x.id === s.id) ?? s);
    setSongs(merged);
    void refreshStats(merged);
    setSongModalOpen(false);
    setEditingSong(null);
    showToast('Música removida.');
  };

  const handleMoveSongOrder = async (song: Song, direction: 'up' | 'down') => {
    const list = [...(songsByBlock.get(song.blockId) ?? [])];
    const idx = list.findIndex((s) => s.id === song.id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;

    [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
    const normalized = list.map((s, i) => ({ ...s, order: i }));
    await saveSongsBulk(normalized);
    setSongs((prev) => prev.map((s) => normalized.find((x) => x.id === s.id) ?? s));
  };

  // Configurações / Backup / Demo
  const handleRequestPersist = async () => {
    const granted = await requestPersistentStorage();
    await refreshStats(songs);
    showToast(
      granted
        ? 'Armazenamento protegido neste navegador!'
        : 'Este navegador já gerencia a proteção automaticamente.',
    );
  };

  const handleExportBackup = () => {
    const json = buildBackupJson(blocks, songs);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `palco5-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exportado.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const raw = await file.text();
      const imported = parseBackupJson(raw);
      await saveBlocksBulk(imported.blocks);
      await saveSongsBulk(imported.songs);
      const reloaded = await loadAllData();
      setBlocks(reloaded.blocks);
      setSongs(reloaded.songs);
      void refreshStats(reloaded.songs);
      showToast('Backup importado. Reimporte os arquivos WAV se estiver em outro aparelho.');
    } catch {
      showToast('Arquivo de backup inválido.');
    }
  };

  const handleLoadDemoBlock = async () => {
    const demoBlock: Block = {
      id: createId('blk'),
      name: `Bloco ${blocks.length + 1} — Demo Acústica`,
      category: 'MPB',
      notes: 'Exemplo completo (5/5) com faixas WAV reais sintetizadas para teste.',
      order: blocks.length,
      createdAt: Date.now(),
    };

    const tracks = [
      { title: 'Abertura em Dó', artist: 'Teste WAV', key: 'C', bpm: 84, freqs: [261.63, 329.63, 392.0], note: 'Acorde de boas-vindas — entrar após 4 tempos.' },
      { title: 'Balada em Lá Menor', artist: 'Teste WAV', key: 'Am', bpm: 76, freqs: [220.0, 261.63, 329.63], note: 'Voz suave no primeiro verso.' },
      { title: 'Groove em Sol', artist: 'Teste WAV', key: 'G', bpm: 108, freqs: [196.0, 246.94, 293.66], note: 'Interagir com o público no refrão.' },
      { title: 'Clima em Fá Maior', artist: 'Teste WAV', key: 'F', bpm: 92, freqs: [174.61, 220.0, 261.63], note: 'Subir dinâmica na ponte.' },
      { title: 'Fechamento em Mi', artist: 'Teste WAV', key: 'E', bpm: 118, freqs: [164.81, 207.65, 246.94], note: 'Agradecer e encerrar o bloco!' },
    ];

    await saveBlock(demoBlock);
    const createdSongs: Song[] = [];

    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      const wavBlob = synthesizeDemoWav(t.freqs, 10, 22050);
      const sng: Song = {
        id: createId('sng'),
        blockId: demoBlock.id,
        order: i,
        title: t.title,
        artist: t.artist,
        key: t.key,
        bpm: t.bpm,
        notes: t.note,
        sourceType: 'local',
        fileName: `${t.title}.wav`,
        mimeType: 'audio/wav',
        fileSize: wavBlob.size,
        duration: 10,
        specs: { codec: 'WAV 16-bit', sampleRate: 22050, bitDepth: 16, channels: 1 },
        createdAt: Date.now() + i,
      };
      await saveSong(sng, wavBlob);
      createdSongs.push(sng);
    }

    const nextSongs = [...songs, ...createdSongs];
    setBlocks((prev) => [...prev, demoBlock]);
    setSongs(nextSongs);
    void refreshStats(nextSongs);
    setActiveTab('blocks');
    showToast('Bloco de exemplo (5/5 WAVs) carregado!');
  };

  const handlePlaySongAndHint = (song: Song) => {
    void player.playSong(song);
    if (song.sourceType === 'youtube_link') {
      setStageOpen(true);
    }
  };

  const progressPct =
    player.state.duration > 0
      ? Math.min(100, (player.state.currentTime / player.state.duration) * 100)
      : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <img src="./icon-192.png" alt="Palco5" />
          </div>
          <div className="brand-text">
            <h1 className="brand-title">Palco5</h1>
            <span className="brand-sub">5 músicas/bloco · WAV</span>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={openCreateBlock}
            id="btn-new-block"
          >
            <Plus size={16} strokeWidth={2.6} />
            <span>Novo bloco</span>
          </button>
        </div>
      </header>

      <main className={`main-content ${player.state.currentSong && !stageOpen ? 'has-mini-player' : ''}`}>
        {activeTab === 'blocks' ? (
          <>
            {blocks.length > 0 && (
              <>
                <div className="search-row">
                  <div className="search-box">
                    <Search size={16} />
                    <input
                      type="search"
                      className="search-input"
                      placeholder="Buscar música, artista, bloco ou tom..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      id="search-repertoire"
                    />
                    {search && (
                      <button
                        type="button"
                        className="search-clear"
                        onClick={() => setSearch('')}
                        aria-label="Limpar busca"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="stats-strip">
                  <div className="stats-strip-item">
                    <Layers size={14} color="var(--accent-bright)" />
                    <span>
                      <strong>{blocks.length}</strong> bloco{blocks.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="stats-strip-item">
                    <Disc3 size={14} color="var(--accent-bright)" />
                    <span>
                      <strong>{songs.length}</strong> faixa{songs.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="stats-strip-item">
                    <HardDrive size={14} color="var(--success)" />
                    <strong>{formatBytes(storageStats.localAudioBytes)}</strong>
                  </div>
                </div>
              </>
            )}

            {isLoaded && blocks.length === 0 ? (
              <section className="empty-state">
                <div className="empty-icon-wrap">
                  <img src="./icon-192.png" alt="" />
                </div>
                <h2 className="empty-title">Seu repertório em blocos de 5</h2>
                <p className="empty-desc">
                  Importe seus arquivos <strong>.WAV</strong> locais (salvos offline no celular) e organize cada show em blocos de exatamente cinco músicas.
                </p>
                <div className="empty-actions">
                  <button type="button" className="btn-primary btn-block" onClick={openCreateBlock}>
                    <Plus size={18} />
                    <span>Criar primeiro bloco</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-block"
                    onClick={handleLoadDemoBlock}
                  >
                    <Sparkles size={16} color="var(--accent-bright)" />
                    <span>Testar bloco de exemplo (5 WAVs)</span>
                  </button>
                </div>
              </section>
            ) : (
              <section className="blocks-grid" aria-label="Blocos do repertório">
                {filteredBlocks.map((block) => {
                  const globalIdx = blocks.findIndex((b) => b.id === block.id);
                  return (
                    <BlockCard
                      key={block.id}
                      block={block}
                      blockIndex={globalIdx}
                      totalBlocks={blocks.length}
                      songs={songsByBlock.get(block.id) ?? []}
                      currentSongId={player.state.currentSong?.id ?? null}
                      isPlaying={player.state.isPlaying}
                      onPlaySong={handlePlaySongAndHint}
                      onTogglePlay={() => void player.togglePlay()}
                      onAddSong={(id) => void openAddSong(id)}
                      onEditSong={(song) => {
                        setEditingSong(song);
                        setTargetBlockId(song.blockId);
                        setSongModalOpen(true);
                      }}
                      onMoveSongOrder={(song, dir) => void handleMoveSongOrder(song, dir)}
                      onEditBlock={(blk) => {
                        setEditingBlock(blk);
                        setBlockModalOpen(true);
                      }}
                      onDeleteBlock={(blk) => void handleDeleteBlock(blk)}
                      onMoveBlockOrder={(blk, dir) => void handleMoveBlockOrder(blk, dir)}
                    />
                  );
                })}
                {blocks.length > 0 && filteredBlocks.length === 0 && (
                  <div className="empty-state">
                    <h2 className="empty-title">Nada encontrado</h2>
                    <p className="empty-desc">Nenhum bloco ou música combina com "{search}".</p>
                    <button type="button" className="btn-secondary" onClick={() => setSearch('')}>
                      Limpar busca
                    </button>
                  </div>
                )}
              </section>
            )}
          </>
        ) : (
          <SettingsView
            stats={storageStats}
            blockCount={blocks.length}
            songCount={songs.length}
            onRequestPersist={handleRequestPersist}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onLoadDemoBlock={handleLoadDemoBlock}
          />
        )}
      </main>

      {player.state.currentSong && !stageOpen && (
        <div className="mini-player" role="region" aria-label="Player ativo">
          <div className="mini-progress-track">
            <div className="mini-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="mini-player-inner">
            <div className="mini-info" onClick={() => setStageOpen(true)}>
              <div className="mini-title">{player.state.currentSong.title}</div>
              <div className="mini-sub">
                <span className="mini-sub-block">
                  {player.state.currentBlock?.name}
                  {player.state.currentSong.key ? ` · ${player.state.currentSong.key}` : ''}
                </span>
                <span className="mini-sub-time">
                  {player.state.currentSong.sourceType === 'local'
                    ? `${formatDuration(player.state.currentTime)} / ${formatDuration(player.state.duration)}`
                    : 'Online'}
                </span>
              </div>
            </div>

            <div className="mini-controls">
              {player.state.currentSong.sourceType === 'local' && (
                <button
                  type="button"
                  className="mini-play-btn"
                  onClick={() => void player.togglePlay()}
                  aria-label={player.state.isPlaying ? 'Pausar' : 'Tocar'}
                >
                  {player.state.isPlaying ? (
                    <Pause size={20} fill="currentColor" />
                  ) : (
                    <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />
                  )}
                </button>
              )}
              <button
                type="button"
                className="btn-icon"
                onClick={player.playNext}
                disabled={!player.state.hasNext}
                aria-label="Próxima música"
              >
                <SkipForward size={18} />
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="bottom-nav" aria-label="Navegação principal">
        <button
          type="button"
          className={`nav-item ${activeTab === 'blocks' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('blocks')}
          id="nav-blocks"
        >
          <Layers size={20} />
          <span>Blocos</span>
        </button>

        <button
          type="button"
          className="nav-item"
          onClick={() => void openAddSong('')}
          id="nav-add-song"
        >
          <Plus size={22} />
          <span>Importar</span>
        </button>

        <button
          type="button"
          className={`nav-item ${stageOpen ? 'is-active' : ''}`}
          onClick={() => {
            if (player.state.currentSong) {
              setStageOpen(true);
            } else {
              const firstSong = songs[0];
              if (firstSong) {
                void player.playSong(firstSong);
                setStageOpen(true);
              } else {
                showToast('Adicione uma música para abrir o Modo Palco.');
              }
            }
          }}
          id="nav-stage"
        >
          <Disc3 size={20} />
          <span>Palco</span>
        </button>

        <button
          type="button"
          className={`nav-item ${activeTab === 'settings' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('settings')}
          id="nav-settings"
        >
          <Settings size={20} />
          <span>Armazém</span>
        </button>
      </nav>

      {blockModalOpen && (
        <BlockModal
          initialBlock={editingBlock}
          suggestedNumber={blocks.length + 1}
          onSave={(data) => void handleSaveBlock(data)}
          onClose={() => {
            setBlockModalOpen(false);
            setEditingBlock(null);
          }}
        />
      )}

      {songModalOpen && (
        <SongModal
          blocks={blocks}
          songs={songs}
          initialSong={editingSong}
          defaultBlockId={targetBlockId || NEW_BLOCK_SENTINEL}
          onSave={handleSaveSong}
          onSaveBatch={handleSaveSongsBatch}
          onDelete={(song) => void handleDeleteSong(song)}
          onClose={() => {
            setSongModalOpen(false);
            setEditingSong(null);
          }}
        />
      )}

      {stageOpen && player.state.currentSong && (
        <StagePlayerModal
          player={player.state}
          onClose={() => setStageOpen(false)}
          onTogglePlay={() => void player.togglePlay()}
          onPrev={player.playPrev}
          onNext={player.playNext}
          onSeek={player.seek}
          onSeekRelative={player.seekRelative}
          onToggleAutoAdvance={player.toggleAutoAdvance}
          onToggleWakeLock={() => void player.toggleWakeLock()}
        />
      )}

      {toast && (
        <div
          className={`toast ${player.state.currentSong && !stageOpen ? 'has-mini-player' : ''}`}
          role="status"
          aria-live="polite"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
