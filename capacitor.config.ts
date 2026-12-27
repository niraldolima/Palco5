import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.palco5.app',
  appName: 'Palco5',
  webDir: 'dist',
  backgroundColor: '#0d0d0e',
  android: {
    allowMixedContent: false,
    captureInput: true,
    backgroundColor: '#0d0d0e',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0d0d0e',
    },
  },
};

export default config;
