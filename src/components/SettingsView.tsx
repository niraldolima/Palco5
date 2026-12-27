import { useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  CheckCircle2,
  Download,
  HardDrive,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { StorageStats } from '../types/repertoire';
import { formatBytes } from '../utils/format';

interface SettingsViewProps {
  stats: StorageStats;
  blockCount: number;
  songCount: number;
  onRequestPersist: () => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onLoadDemoBlock: () => Promise<void>;
}

export function SettingsView({
  stats,
  blockCount,
  songCount,
  onRequestPersist,
  onExportBackup,
  onImportBackup,
  onLoadDemoBlock,
}: SettingsViewProps) {
  const importRef = useRef<HTMLInputElement | null>(null);
  const usedPct =
    stats.quotaBytes > 0 ? Math.min(100, (stats.usageBytes / stats.quotaBytes) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 680, width: '100%', margin: '0 auto' }}>
      <section className="settings-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HardDrive size={18} color="var(--accent-bright)" />
            <span>Armazenamento WAV Offline</span>
          </h2>
          {stats.isPersisted && (
            <span className="chip chip-wav">
              <ShieldCheck size={11} /> Protegido
            </span>
          )}
        </div>

        <div className="storage-meter-track">
          <div className="storage-meter-fill" style={{ width: `${Math.max(usedPct, stats.localAudioBytes > 0 ? 4 : 0)}%` }} />
        </div>

        <div className="storage-numbers">
          <span>{formatBytes(stats.localAudioBytes)} em áudios ({stats.localSongCount} faixas)</span>
          <span>
            {stats.quotaBytes > 0 ? `Limite est.: ${formatBytes(stats.quotaBytes)}` : 'Quota local'}
          </span>
        </div>

        <div className="info-box">
          <strong>Guia rápido de espaço para WAV no celular:</strong> um WAV estéreo (44,1 kHz / 16-bit) ocupa cerca de <strong>10 MB/min</strong> (~40 MB por música · ~200 MB por bloco de 5). Se o espaço ficar curto, você também pode importar <strong>.FLAC</strong> ou <strong>.M4A/.MP3</strong>.
        </div>

        {!stats.isPersisted && (
          <button type="button" className="btn-secondary btn-block" onClick={onRequestPersist}>
            <ShieldCheck size={16} />
            <span>Proteger arquivos contra limpeza automática</span>
          </button>
        )}
      </section>

      <section className="settings-card">
        <h2>Backup do Repertório</h2>
        <p className="helper-text" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          Atualmente: <strong>{blockCount} bloco(s)</strong> e <strong>{songCount} música(s)</strong>. O backup em JSON salva a estrutura dos blocos, tons, BPM, notas e links. Os arquivos .WAV permanecem no seu aparelho por serem grandes.
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" style={{ flex: 1, minWidth: 160 }} onClick={onExportBackup}>
            <Download size={16} />
            <span>Exportar backup (.json)</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImportBackup(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, minWidth: 160 }}
            onClick={() => importRef.current?.click()}
          >
            <Upload size={16} />
            <span>Importar backup</span>
          </button>
        </div>

        <button type="button" className="btn-secondary" onClick={onLoadDemoBlock}>
          <Sparkles size={16} color="var(--accent-bright)" />
          <span>Criar bloco de exemplo (com WAVs de teste)</span>
        </button>
      </section>

      <section className="settings-card">
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Smartphone size={18} color="var(--accent-bright)" />
          <span>{Capacitor.isNativePlatform() ? 'App Android Nativo' : 'Instalar no celular'}</span>
        </h2>
        {Capacitor.isNativePlatform() ? (
          <p className="helper-text" style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.5, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <CheckCircle2 size={16} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              Você está usando o <strong>Palco5 nativo para Android</strong>. Todos os menus e os arquivos <strong>.WAV</strong> importados ficam salvos localmente no aparelho e funcionam <strong>100% offline</strong> (inclusive em modo avião).
            </span>
          </p>
        ) : (
          <p className="helper-text" style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            • <strong>Android (APK nativo):</strong> baixe o instalador em <em>Releases</em> do GitHub para uso 100% offline.<br />
            • <strong>Android (Chrome):</strong> menu (⋮) → <em>Adicionar à tela inicial</em>.<br />
            • <strong>iPhone (Safari):</strong> <em>Compartilhar</em> → <em>Adicionar à Tela de Início</em>.
          </p>
        )}
      </section>
    </div>
  );
}
