# Palco5 — Repertório em Blocos de 5 Músicas

Aplicativo **mobile-first (PWA)** criado para cantores organizarem seus playbacks e karaokês em **blocos de exatamente 5 músicas**, com armazenamento **offline** para arquivos `.WAV` locais (além de `.FLAC`, `.M4A`, `.MP3`, `.OGG`) e suporte opcional a links oficiais do YouTube (somente online, sem download).

## Recursos principais
- **Blocos rígidos de 5 músicas:** barra visual de 5 slots, alerta automático de bloco completo e criação automática do próximo bloco ao adicionar a 6ª faixa.
- **Armazenamento offline em WAV (`IndexedDB`):** os arquivos ficam salvos localmente no celular para tocar mesmo sem internet no palco.
- **Leitor binário de cabeçalho `RIFF/WAVE`:** exibe taxa de amostragem (`44.1 kHz`, `48 kHz`), profundidade de bits (`16-bit`, `24-bit`), canais (Estéreo/Mono), duração e tamanho sem carregar o áudio inteiro na RAM.
- **Modo Palco (tela cheia):** interface escura com botões grandes para uso com uma mão, *Wake Lock* (manter tela acesa), opção de avançar automaticamente ou parar ao fim da faixa, notas de palco visíveis e integração com controles de tela de bloqueio/Bluetooth (`Media Session API`).
- **Armazém & Backup:** medidor de espaço usado, proteção de armazenamento persistente (`navigator.storage.persist()`) e exportação/importação da estrutura do repertório em `.json`.
- **Responsivo:** pensado primeiro para celular, expandindo automaticamente para tablet (2 colunas) e desktop (3 colunas).

## Como executar localmente
```bash
npm install
npm run dev
```

## Build de produção (PWA)
```bash
npm run build
npm run preview
```

> **Nota:** o Palco5 não realiza download nem conversão de vídeos do YouTube. Para uso offline no palco, importe arquivos `.WAV` ou outros áudios que você já possua legalmente no aparelho.
