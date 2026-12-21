import type { CapacitorConfig } from '@capacitor/cli';

// App Android (APK) costruita da GitHub: stessa app della versione web, con i dati dentro l'app.
const config: CapacitorConfig = {
  appId: 'it.magazzini.app',
  appName: 'Magazzini',
  webDir: 'dist',
  android: { backgroundColor: '#f4f2ee' },
};

export default config;
