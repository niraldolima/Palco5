import type { AudioSpecs } from '../types/repertoire';

export interface ParsedWavMetadata {
  isWav: boolean;
  duration?: number;
  specs: AudioSpecs;
}

/**
 * Lê o cabeçalho binário RIFF/WAVE sem carregar o áudio inteiro na memória,
 * preservando desempenho no celular mesmo com arquivos WAV grandes.
 */
export async function parseAudioHeader(file: File | Blob, fileName = ''): Promise<ParsedWavMetadata> {
  const lowerName = fileName.toLowerCase();
  const isWavHint =
    file.type === 'audio/wav' ||
    file.type === 'audio/x-wav' ||
    file.type === 'audio/wave' ||
    lowerName.endsWith('.wav');

  if (!isWavHint && file.size < 44) {
    return {
      isWav: false,
      specs: { codec: detectCodecLabel(fileName, file.type) },
    };
  }

  try {
    // Lê apenas os primeiros 256 KB para localizar os chunks fmt e data com rapidez
    const headerSlice = file.slice(0, Math.min(file.size, 262_144));
    const buffer = await headerSlice.arrayBuffer();
    if (buffer.byteLength < 44) {
      return {
        isWav: false,
        specs: { codec: detectCodecLabel(fileName, file.type) },
      };
    }

    const view = new DataView(buffer);
    const riff = readAscii(view, 0, 4);
    const wave = readAscii(view, 8, 4);

    if (riff !== 'RIFF' || wave !== 'WAVE') {
      return {
        isWav: false,
        specs: { codec: detectCodecLabel(fileName, file.type) },
      };
    }

    let offset = 12;
    let audioFormat = 1;
    let channels = 0;
    let sampleRate = 0;
    let byteRate = 0;
    let bitDepth = 0;
    let dataSize = 0;

    while (offset + 8 <= buffer.byteLength) {
      const chunkId = readAscii(view, offset, 4);
      const chunkSize = view.getUint32(offset + 4, true);

      if (chunkId === 'fmt ' && offset + 8 + 16 <= buffer.byteLength) {
        audioFormat = view.getUint16(offset + 8, true);
        channels = view.getUint16(offset + 10, true);
        sampleRate = view.getUint32(offset + 12, true);
        byteRate = view.getUint32(offset + 16, true);
        bitDepth = view.getUint16(offset + 22, true);
      } else if (chunkId === 'data') {
        dataSize = chunkSize;
        break;
      }

      // Chunks RIFF são alinhados em 2 bytes
      offset += 8 + chunkSize + (chunkSize % 2);
      if (chunkSize === 0 && chunkId !== 'data') break;
    }

    let duration: number | undefined;
    if (byteRate > 0 && dataSize > 0 && dataSize <= file.size) {
      duration = dataSize / byteRate;
    } else if (byteRate > 0 && file.size > 44) {
      duration = (file.size - 44) / byteRate;
    }

    const codecLabel =
      audioFormat === 3
        ? 'WAV Float'
        : bitDepth > 0
          ? `WAV ${bitDepth}-bit`
          : 'WAV PCM';

    return {
      isWav: true,
      duration: duration && Number.isFinite(duration) ? duration : undefined,
      specs: {
        sampleRate: sampleRate || undefined,
        bitDepth: bitDepth || undefined,
        channels: channels || undefined,
        codec: codecLabel,
      },
    };
  } catch {
    return {
      isWav: isWavHint,
      specs: { codec: detectCodecLabel(fileName, file.type) },
    };
  }
}

function readAscii(view: DataView, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(start + i));
  }
  return out;
}

export function detectCodecLabel(fileName: string, mimeType = ''): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.wav') || mimeType.includes('wav')) return 'WAV';
  if (lower.endsWith('.flac') || mimeType.includes('flac')) return 'FLAC';
  if (lower.endsWith('.m4a') || mimeType.includes('mp4')) return 'M4A';
  if (lower.endsWith('.mp3') || mimeType.includes('mpeg')) return 'MP3';
  if (lower.endsWith('.ogg') || mimeType.includes('ogg')) return 'OGG';
  if (lower.endsWith('.aac') || mimeType.includes('aac')) return 'AAC';
  return 'Áudio';
}

/**
 * Lê a duração de qualquer formato de áudio via elemento HTMLAudioElement como fallback.
 */
export function probeAudioDuration(blob: Blob): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';

    const finish = (value?: number) => {
      audio.src = '';
      URL.revokeObjectURL(url);
      resolve(value && Number.isFinite(value) && value > 0 ? value : undefined);
    };

    const timer = window.setTimeout(() => finish(undefined), 5000);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      finish(undefined);
    };
    audio.src = url;
  });
}

/**
 * Gera um arquivo WAV PCM 16-bit real em memória com acordes suaves,
 * usado apenas no botão opcional de "Bloco de Exemplo" para testar o player offline.
 */
export function synthesizeDemoWav(chordFreqs: number[], durationSec = 10, sampleRate = 22050): Blob {
  const numSamples = Math.floor(sampleRate * durationSec);
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataByteLength = numSamples * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.12);
    const release = Math.min(1, (durationSec - t) / 0.6);
    const pulse = 0.85 + 0.15 * Math.sin(2 * Math.PI * 1.5 * t);
    let sample = 0;

    for (let c = 0; c < chordFreqs.length; c++) {
      const freq = chordFreqs[c];
      const harmonic =
        Math.sin(2 * Math.PI * freq * t) * 0.72 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.18 +
        Math.sin(2 * Math.PI * freq * 0.5 * t) * 0.1;
      sample += harmonic / chordFreqs.length;
    }

    const value = Math.max(-1, Math.min(1, sample * 0.35 * attack * release * pulse));
    view.setInt16(44 + i * 2, Math.round(value * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}
