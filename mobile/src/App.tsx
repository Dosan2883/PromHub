import { useEffect, useMemo, useRef, useState } from "react";
import Constants from "expo-constants";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewNavigation } from "react-native-webview";

const WEB_VIEW_LOAD_TIMEOUT_MS = 15_000;
const PROMHUB_WEB_PORT = 5173;

/** src/styles.css의 :root 변수와 값을 맞춘 네이티브 팔레트. 웹과 같은 보라 브랜드를 쓴다. */
const PALETTE = {
  ink: "#25204a",
  paper: "#ffffff",
  line: "#ede9f6",
  muted: "#6e6a8f",
  faint: "#767191",
  accent: "#7a3ff2",
  accentStrong: "#6430d6",
  accentSoft: "#c6b0fb",
  accentTint: "#f1e9ff",
  danger: "#b3261e",
};

function expoLanPromHubUrl(): string | undefined {
  const hostUri = Constants.expoConfig?.hostUri?.trim();
  if (!hostUri) return undefined;
  try {
    const expoUrl = new URL(hostUri.includes("://") ? hostUri : `http://${hostUri}`);
    const host = expoUrl.hostname;
    if (!host || host === "localhost" || host === "127.0.0.1") return undefined;
    return `http://${host}:${PROMHUB_WEB_PORT}/`;
  } catch {
    return undefined;
  }
}

function configuredPromHubUrl(): string | undefined {
  const expoLanUrl = expoLanPromHubUrl();
  if (expoLanUrl) return expoLanUrl;
  const value = process.env.EXPO_PUBLIC_PROMHUB_URL?.trim();
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function SetupRequired(): React.JSX.Element {
  return (
    <View style={styles.messagePanel}>
      <Text style={styles.kicker}>PROMHUB NATIVE</Text>
      <Text style={styles.messageTitle}>웹 서버 주소가 필요합니다.</Text>
      <Text style={styles.messageBody}>
        Expo의 컴퓨터 LAN 주소를 확인하지 못했습니다. LAN 모드로 다시 실행하거나 PromHub 주소를 직접 설정하세요.
      </Text>
      <View style={styles.codePanel}>
        <Text selectable style={styles.codeText}>
          pnpm run app -- --clear
        </Text>
      </View>
    </View>
  );
}

function PromHubWebView({ url }: { url: string }): React.JSX.Element {
  const webView = useRef<WebView | null>(null);
  const menuButtonRef = useRef<View>(null);
  const webContainerRef = useRef<View>(null);
  const loadTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [webViewKey, setWebViewKey] = useState(0);
  const [canGoBack, setCanGoBack] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const appOrigin = useMemo(() => new URL(url).origin, [url]);

  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!canGoBack) return false;
      webView.current?.goBack();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  const finishLoading = (): void => {
    clearTimeout(loadTimeout.current);
    loadTimeout.current = undefined;
    setIsLoading(false);
  };

  const startLoading = (): void => {
    clearTimeout(loadTimeout.current);
    setError(undefined);
    setIsLoading(true);
    loadTimeout.current = setTimeout(() => {
      webView.current?.stopLoading();
      setIsLoading(false);
      setError(`15초 안에 응답하지 않았습니다: ${url}`);
    }, WEB_VIEW_LOAD_TIMEOUT_MS);
  };

  useEffect(() => {
    startLoading();
    return () => clearTimeout(loadTimeout.current);
  }, [url]);

  const reload = (): void => {
    startLoading();
    if (webView.current) webView.current.reload();
    else setWebViewKey((current) => current + 1);
  };

  /**
   * 웹 쪽 "더 보기" 드롭다운(main.ts의 .app-menu)을 열고 닫는다. 상태는 웹 페이지가 들고 있다.
   * 버튼은 RN 네이티브 헤더에 있고 드롭다운은 웹뷰 안에 있어 좌표계가 다르므로, 버튼과
   * 웹뷰 컨테이너의 화면 절대 좌표를 각각 재서 뺀 값(웹뷰 기준 상대 좌표)을 이벤트로 넘긴다.
   */
  const toggleAppMenu = (): void => {
    const button = menuButtonRef.current;
    const container = webContainerRef.current;
    if (!button || !container) {
      webView.current?.injectJavaScript("window.dispatchEvent(new CustomEvent('promhub:toggle-app-menu')); true;");
      return;
    }
    button.measureInWindow((buttonX, buttonY, _buttonWidth, buttonHeight) => {
      container.measureInWindow((containerX, containerY) => {
        const detail = { left: buttonX - containerX, top: buttonY - containerY + buttonHeight + 6 };
        webView.current?.injectJavaScript(
          `window.dispatchEvent(new CustomEvent('promhub:toggle-app-menu', { detail: ${JSON.stringify(detail)} })); true;`,
        );
      });
    });
  };

  const shouldLoad = (request: WebViewNavigation): boolean => {
    try {
      const destination = new URL(request.url);
      if (destination.origin === appOrigin || request.url === "about:blank") return true;
      void Linking.openURL(request.url);
      return false;
    } catch {
      return false;
    }
  };

  return (
    <View style={styles.appFrame}>
      <View style={styles.nativeHeader}>
        <View style={styles.headerLeft}>
          <Pressable
            ref={menuButtonRef}
            accessibilityRole="button"
            accessibilityLabel="더 보기 메뉴 열기"
            onPress={toggleAppMenu}
            style={({ pressed }) => [styles.menuButton, pressed && styles.menuButtonPressed]}
          >
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
          </Pressable>
          <View>
            <Text style={styles.headerKicker}>PROMHUB</Text>
            <Text style={styles.headerTitle}>AI 콘텐츠 스튜디오</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="화면 새로고침"
          onPress={reload}
          style={({ pressed }) => [styles.reloadButton, pressed && styles.reloadButtonPressed]}
        >
          <Text style={styles.reloadButtonText}>새로고침</Text>
        </Pressable>
      </View>

      <View ref={webContainerRef} style={styles.webContainer}>
        <WebView
          key={webViewKey}
          ref={webView}
          source={{ uri: url }}
          originWhitelist={["http://*", "https://*"]}
          onShouldStartLoadWithRequest={shouldLoad}
          onNavigationStateChange={(state) => setCanGoBack(state.canGoBack)}
          onLoadStart={startLoading}
          onLoadEnd={finishLoading}
          onError={(event) => {
            finishLoading();
            setError(event.nativeEvent.description || "PromHub 웹 화면에 연결하지 못했습니다.");
          }}
          onHttpError={(event) => {
            finishLoading();
            setError(`PromHub 서버가 HTTP ${event.nativeEvent.statusCode} 오류를 반환했습니다.`);
          }}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          pullToRefreshEnabled
          allowsBackForwardNavigationGestures
          mixedContentMode="compatibility"
          setSupportMultipleWindows={false}
          applicationNameForUserAgent="PromHubNative/0.1"
          style={styles.webView}
        />

        {isLoading ? (
          <View pointerEvents="none" style={styles.loadingOverlay}>
            <ActivityIndicator color={PALETTE.accent} size="large" />
            <Text style={styles.loadingText}>PromHub를 불러오는 중입니다.</Text>
            <Text selectable style={styles.loadingUrl}>{url}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorOverlay}>
            <Text style={styles.errorTitle}>서버에 연결할 수 없습니다.</Text>
            <Text style={styles.errorBody}>{error}</Text>
            <Text style={styles.errorHint}>컴퓨터와 휴대폰의 Wi-Fi, 웹 서버 주소와 실행 상태를 확인하세요.</Text>
            <Pressable onPress={reload} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>다시 연결</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function App(): React.JSX.Element {
  const promHubUrl = configuredPromHubUrl();
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.paper} />
      <SafeAreaView edges={["top", "right", "bottom", "left"]} style={styles.safeArea}>
        {promHubUrl ? <PromHubWebView url={promHubUrl} /> : <SetupRequired />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: PALETTE.paper },
  appFrame: { flex: 1, backgroundColor: PALETTE.paper },
  nativeHeader: {
    minHeight: 66,
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: PALETTE.paper,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomColor: PALETTE.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  menuButton: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: PALETTE.line,
  },
  menuButtonPressed: { backgroundColor: PALETTE.accentTint, borderColor: PALETTE.accentSoft },
  menuBar: { width: 16, height: 2, borderRadius: 2, backgroundColor: PALETTE.ink },
  headerKicker: { color: PALETTE.accent, fontSize: 10, fontWeight: "800", letterSpacing: 1.8 },
  headerTitle: { marginTop: 3, color: PALETTE.ink, fontSize: 16, fontWeight: "700" },
  reloadButton: { minHeight: 40, justifyContent: "center", paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: PALETTE.line },
  reloadButtonPressed: { borderColor: PALETTE.accentSoft, backgroundColor: PALETTE.accentTint },
  reloadButtonText: { color: PALETTE.ink, fontSize: 12, fontWeight: "700" },
  webContainer: { flex: 1, position: "relative", backgroundColor: PALETTE.paper },
  webView: { flex: 1, backgroundColor: PALETTE.paper },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    backgroundColor: PALETTE.paper,
  },
  loadingText: { color: PALETTE.muted, fontSize: 13 },
  loadingUrl: { maxWidth: "86%", color: PALETTE.faint, fontSize: 11, textAlign: "center" },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "flex-start",
    justifyContent: "center",
    padding: 28,
    backgroundColor: PALETTE.paper,
  },
  errorTitle: { color: PALETTE.ink, fontSize: 24, fontWeight: "800", letterSpacing: -0.8 },
  errorBody: { marginTop: 12, color: PALETTE.danger, fontSize: 14, lineHeight: 21 },
  errorHint: { marginTop: 8, color: PALETTE.muted, fontSize: 13, lineHeight: 20 },
  retryButton: { minHeight: 48, marginTop: 24, justifyContent: "center", paddingHorizontal: 20, borderRadius: 999, backgroundColor: PALETTE.accent },
  retryButtonText: { color: PALETTE.paper, fontSize: 14, fontWeight: "800" },
  messagePanel: { flex: 1, justifyContent: "center", padding: 28, backgroundColor: PALETTE.paper },
  kicker: { color: PALETTE.accent, fontSize: 11, fontWeight: "800", letterSpacing: 1.8 },
  messageTitle: { marginTop: 14, color: PALETTE.ink, fontSize: 30, fontWeight: "800", letterSpacing: -1.2 },
  messageBody: { marginTop: 16, color: PALETTE.muted, fontSize: 15, lineHeight: 24 },
  codePanel: { marginTop: 24, padding: 16, borderRadius: 10, backgroundColor: PALETTE.ink },
  codeText: { color: PALETTE.accentTint, fontSize: 12, lineHeight: 19 },
});
