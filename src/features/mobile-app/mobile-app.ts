import serviceWorkerUrl from "./service-worker.ts?worker&url";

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

  // 마크업은 네비게이션 슬롯 한 곳에만 넣는다. 좁은 폭에서 하단 고정 바로 바뀌는 것은
  // 전부 CSS가 결정하므로, 창 크기가 바뀌어도 다시 붙일 필요가 없다.
  const slot = document.querySelector<HTMLElement>(".app-nav__actions");
  if (!slot) return;

  const toolbar = document.createElement("div");
  toolbar.className = "mobile-toolbar";
  toolbar.hidden = true;
  toolbar.setAttribute("aria-live", "polite");
  toolbar.innerHTML = `
    <span class="mobile-toolbar__status" hidden>
      <span class="mobile-toolbar__short" aria-hidden="true"></span>
      <span class="mobile-toolbar__full"></span>
    </span>`;
  slot.append(toolbar);

  const status = toolbar.querySelector<HTMLElement>(".mobile-toolbar__status");
  const shortText = toolbar.querySelector<HTMLElement>(".mobile-toolbar__short");
  const fullText = toolbar.querySelector<HTMLElement>(".mobile-toolbar__full");
  if (!status || !shortText || !fullText) return;

  /**
   * 슬롯이 좁아 눈에는 짧은 라벨만 보이고, 원래의 긴 문장은 보조기기와 툴팁에 그대로 남는다.
   * 520px 이하에서는 CSS가 둘을 맞바꿔 하단 바에 긴 문장이 보인다.
   */
  const setStatus = (short: string, full: string): void => {
    shortText.textContent = short;
    fullText.textContent = full;
    status.hidden = !full;
    if (full) status.title = full;
    else status.removeAttribute("title");
  };

  const updateNetworkStatus = (): void => {
    if (navigator.onLine) {
      delete document.documentElement.dataset.offline;
      setStatus("", "");
      toolbar.hidden = true;
      return;
    }
    // 저장이 막히는 상태라 화면을 옮겨도 유지되어야 한다. <html> 속성이면 화면 전환에 지워지지 않고
    // 네비게이션 전체의 상태 표현을 CSS만으로 처리할 수 있다.
    document.documentElement.dataset.offline = "true";
    setStatus("오프라인", "오프라인 · 저장된 화면만 사용할 수 있습니다.");
    toolbar.hidden = false;
  };

  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("offline", updateNetworkStatus);
  window.visualViewport?.addEventListener("resize", updateViewportHeight);
  window.addEventListener("orientationchange", updateViewportHeight);
  updateViewportHeight();
  updateNetworkStatus();

  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => {
      void navigator.serviceWorker.register(serviceWorkerUrl, { type: "module" })
        .catch((error: unknown) => console.error("PromHub service worker registration failed.", error));
    });
  }
}
