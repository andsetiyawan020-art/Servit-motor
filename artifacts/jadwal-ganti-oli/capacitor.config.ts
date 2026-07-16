import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.jadwalgantiol.app',
  appName: 'Jadwal Ganti Oli',
  webDir: 'dist/public',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    Geolocation: {
      // Permissions are requested at runtime
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#f59e0b',
      sound: 'beep.wav',
    },
    BackgroundRunner: {
      label: 'com.jadwalgantiol.background',
      src: 'background.js',
      event: 'syncOdometer',
      repeat: true,
      interval: 15,
      autoStart: false,
    },
  },
};

export default config;
