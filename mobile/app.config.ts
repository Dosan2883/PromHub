import type { ConfigContext, ExpoConfig } from "expo/config";

/** icon.png은 vite.config.ts의 mobileIcon SVG를 그대로 래스터화한 것이라 PWA 아이콘과 동일하다. */
const ICON_BACKGROUND = "#171914";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "PromHub",
  slug: "promhub",
  scheme: "promhub",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  newArchEnabled: true,
  icon: "./assets/icon.png",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.promhub.app",
  },
  android: {
    package: "com.promhub.app",
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: "./assets/icon.png",
      backgroundColor: ICON_BACKGROUND,
    },
  },
  plugins: [
    [
      "expo-splash-screen",
      {
        image: "./assets/icon.png",
        imageWidth: 220,
        resizeMode: "contain",
        backgroundColor: ICON_BACKGROUND,
      },
    ],
  ],
});
