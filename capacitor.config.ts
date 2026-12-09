import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'net.diski.app',
  appName: 'Diski',
  webDir: 'dist',
  backgroundColor: '#0a0e14',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
