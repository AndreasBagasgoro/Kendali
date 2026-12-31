import type { ConfigContext, ExpoConfig } from 'expo/config';

// Client ID iOS yang dibalik, misalnya com.googleusercontent.apps.123-abc.
// Hanya diperlukan untuk login Google di iPhone.
const iosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Kendali',
  slug: 'kendali',
  scheme: 'kendali',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: { bundleIdentifier: 'com.kendali.app', supportsTablet: false },
  android: {
    package: 'com.kendali.app',
    adaptiveIcon: {
      backgroundColor: '#1D3185',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    // Android memotong gambar menjadi lingkaran selebar 192, jadi simbol harus muat di dalamnya.
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 150, backgroundColor: '#0B2C57' }],
    ...(iosUrlScheme
      ? [['@react-native-google-signin/google-signin', { iosUrlScheme }] as [string, unknown]]
      : []),
  ],
  owner: 'andreasbagasgoro',
  extra: { eas: { projectId: '984996d9-957c-4a24-b8b6-614870752bb1' } },
  experiments: { typedRoutes: true },
});
