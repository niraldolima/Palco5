# Palco5 — Repertório em Blocos de 5 Músicas

Aplicativo **nativo Android (APK)** e **PWA** criado para cantores organizarem playbacks e karaokês em **blocos de exatamente 5 músicas**, com armazenamento **100% offline** para arquivos `.WAV` locais (além de `.FLAC`, `.M4A`, `.MP3`, `.OGG`) e suporte opcional a links oficiais do YouTube (somente online, sem download).

## Recursos principais
- **Android nativo (Capacitor):** todos os assets da interface são embutidos no APK (`br.com.palco5.app`) — abre e funciona **100% offline** (inclusive em modo avião), sem depender de internet.
- **Blocos rígidos de 5 músicas:** barra visual de 5 slots, alerta automático de bloco completo e criação automática do próximo bloco ao adicionar a 6ª faixa.
- **Armazenamento offline em WAV (`IndexedDB`):** os arquivos ficam salvos localmente no celular para tocar mesmo sem internet no palco.
- **Leitor binário de cabeçalho `RIFF/WAVE`:** exibe taxa de amostragem (`44.1 kHz`, `48 kHz`), profundidade de bits (`16-bit`, `24-bit`), canais (Estéreo/Mono), duração e tamanho sem carregar o áudio inteiro na RAM.
- **Modo Palco (tela cheia):** interface escura com botões grandes para uso com uma mão, *Wake Lock* (manter tela acesa), opção de avançar automaticamente ou parar ao fim da faixa, notas de palco visíveis e integração com controles de tela de bloqueio/Bluetooth (`Media Session API`).
- **Armazém & Backup:** medidor de espaço usado, proteção de armazenamento persistente e exportação/importação da estrutura do repertório em `.json`.
- **Responsivo:** pensado primeiro para celular, expandindo automaticamente para tablet (2 colunas) e desktop (3 colunas).

## Download do APK (Android)
Baixe a versão mais recente na aba **Releases** do repositório:
https://github.com/niraldolima/Palco5/releases

## Versão Web / PWA (HTTPS)
https://niraldolima.github.io/Palco5/

## Desenvolvimento & Build
```bash
npm install
npm run dev          # Desenvolvimento local
npm run build        # Build web (dist/)
npx cap sync android # Sincroniza assets com o projeto Android
cd android && ./gradlew assembleDebug # Gera android/app/build/outputs/apk/debug/app-debug.apk
```

> **Nota:** o Palco5 não realiza download nem conversão de vídeos do YouTube. Para uso offline no palco, importe arquivos `.WAV` ou outros áudios que você já possua legalmente no aparelho.
