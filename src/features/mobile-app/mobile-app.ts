import serviceWorkerUrl from "./service-worker.ts?worker&url";

type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isIosDevice(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone(): boolean {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches
    || navigatorWithStandalone.standalone === true;
}

function updateViewportHeight(): void {
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty("--mobile-viewport-height", `${viewportHeight}px`);
}

export function mountMobileApp(): void {
  const isMobileLayout = window.matchMedia("(max-width: 800px), (pointer: coarse)").matches;
  if (isMobileLayout) document.documentElement.classList.add("mobile-layout");

  const isNativeShell = navigator.userAgent.includes("PromHubNative");
  if (isNativeShell) {
    document.documentElement.classList.add("native-shell");
    window.visualViewport?.addEventListener("resize", updateViewportHeight);
    window.addEventListener("orientationchange", updateViewportHeight);
    updateViewportHeight();
    return;
  }

  const toolbar = document.createElement("aside");
  toolbar.className = "mobile-toolbar";
  toolbar.hidden = true;
  toolbar.setAttribute("aria-live", "polite");
  toolbar.innerHTML = `
    <span class="mobile-toolbar__status"></span>
    <button class="mobile-toolbar__install" type="button" hidden>홈 화면에 설치</button>`;
  document.body.append(toolbar);

  const status = toolbar.querySelector<HTMLElement>(".mobile-toolbar__status");
  const installButton = toolbar.querySelector<HTMLButtonElement>(".mobile-toolbar__install");
  if (!status || !installButton) throw new Error("Mobile toolbar could not be initialized.");

  let installPrompt: InstallPromptEvent | undefined;

  const updateNetworkStatus = (): void => {
    if (navigator.onLine) {
      status.textContent = "";
      toolbar.classList.remove("mobile-toolbar--offline");
      toolbar.hidden = installButton.hidden;
      return;
    }
    status.textContent = "오프라인 · 저장된 화면만 사용할 수 있습니다.";
    toolbar.classList.add("mobile-toolbar--offline");
    toolbar.hidden = false;
  };

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    installButton.hidden = false;
    toolbar.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = undefined;
    installButton.hidden = true;
    status.textContent = "PromHub가 홈 화면에 설치되었습니다.";
    toolbar.hidden = false;
    window.setTimeout(updateNetworkStatus, 3_000);
  });

  installButton.addEventListener("click", async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") installButton.hidden = true;
      installPrompt = undefined;
      updateNetworkStatus();
      return;
    }

    if (isIosDevice() && !isStandalone()) {
      status.textContent = "Safari 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택하세요.";
      toolbar.hidden = false;
    }
  });

  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("offline", updateNetworkStatus);
  window.visualViewport?.addEventListener("resize", updateViewportHeight);
  window.addEventListener("orientationchange", updateViewportHeight);
  updateViewportHeight();
  updateNetworkStatus();

  if (isIosDevice() && !isStandalone() && isMobileLayout) {
    installButton.hidden = false;
    toolbar.hidden = false;
  }

  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => {
      void navigator.serviceWorker.register(serviceWorkerUrl, { type: "module" })
        .catch((error: unknown) => console.error("PromHub service worker registration failed.", error));
    });
  }
}
