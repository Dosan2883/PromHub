import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "PromHub",
  slug: "promhub",
  scheme: "promhub",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  newArchEnabled: true,
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.promhub.app",
  },
  android: {
    package: "com.promhub.app",
    versionCode: 1,
  },
});
