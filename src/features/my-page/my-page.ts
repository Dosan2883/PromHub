import { changePassword } from "../auth/auth-api";
import { getCurrentUser } from "../auth/auth-state";
import type { User } from "../auth/types";
/**
 * ⚠️ 기능 간 직접 import 를 피하는 규칙이지만 여기는 **API 모듈**이라 가져다 쓴다 —
 *    같은 서버 자리(`/api/content-studio/keys`)를 두 화면이 쓰는 것이고, 화면 코드가 아니다.
 *    (같은 방식으로 위 `openPostDialog` 도 post-feed 에서 가져온다.)
 */
import {
  deleteStoredApiKey,
  fetchStoredApiKeys,
  lookupModels,
  storeApiKeyOnServer,
  type StoredApiKeySlot,
  type StoredApiKeySummary,
} from "../content-studio/content-studio-api";
/** SNS 계정 줄과 연결·해제 처리는 성과 화면과 한 벌을 나눠 쓴다(40절). */
import { bindSocialAccountActions, socialAccountsMarkup, socialAccountsNotice } from "../leaderboard/social-accounts-panel";
import type { SocialAccount } from "../leaderboard/types";
/** 고른 모델의 저장·판정은 공용 모듈 한 곳에만 있다(52절 (4)) — 스튜디오와 같은 것을 쓴다. */
import { loadStoredModel, storeModel } from "../model-catalog/model-store";
import type { ModelSlot } from "../model-catalog/types";

/**
 * ⚠️ 「내 게시물」을 걷었다 — 안 쓰기로 했다.
 *    딸려 있던 `postCard` · `listPanel` · `EMPTY_COPY` 와 `my-page-api.ts` 도 함께 지웠다.
 *    내 것 목록은 성과의 「배포한 글」과 피드가 맡는다.
 */
type Tab = "profile" | "keys" | "social";

const TAB_IDS: Tab[] = ["profile", "keys", "social"];

function isTab(value: string | undefined): value is Tab {
  return TAB_IDS.includes(value as Tab);
}

function tabs(): { id: Tab; label: string }[] {
  return [
    { id: "profile", label: "내 정보" },
    { id: "keys", label: "AI 키" },
    { id: "social", label: "SNS 연결" },
  ];
}

/**
 * 자리마다 맡길 수 있는 AI 제공자.
 *
 * ⚠️⚠️ `content-studio.ts` 의 `PROVIDER_LABELS`(문구) · `CARD_PROVIDER_LABELS`(카드뉴스) ·
 *    숏폼 `<option value="shotstack">` 과 **같은 값이어야 한다.** 두 화면이 같은 자리에
 *    키를 맡기므로, 한쪽에만 제공자가 있으면 거기서 맡긴 키를 다른 쪽이 이름도 못 붙인다.
 *    ⚠️ 갈라지는 것은 `scripts/verify/labels.ts` 8절이 막는다 — 40절의 「검사로 세우는 것」.
 */
const KEY_SLOTS: { slot: StoredApiKeySlot; label: string; note: string; providers: Record<string, string> }[] = [
  {
    slot: "copy",
    label: "문구",
    note: "제목·본문·해시태그를 씁니다. Gemini·OpenAI·Anthropic 키를 받습니다.",
    providers: { gemini: "Gemini", openai: "OpenAI", anthropic: "Anthropic" },
  },
  {
    slot: "cardNews",
    label: "카드뉴스",
    note: "카드뉴스 그림을 만듭니다. OpenAI·Gemini 키를 받습니다.",
    providers: { pollinations: "Pollinations.ai", openai: "OpenAI", gemini: "Gemini" },
  },
  {
    slot: "shortForm",
    label: "숏폼",
    note: "숏폼 영상을 만듭니다. Shotstack 키를 받습니다.",
    providers: { shotstack: "Shotstack" },
  },
];

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

/**
 * 날짜에 시각까지 붙인다. 같은 날 여러 개를 만드는 일이 잦아
 * 날짜만으로는 어느 것이 나중 것인지 알 수 없다.
 */
function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const hour = date.getHours();
  const meridiem = hour < 12 ? "오전" : "오후";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${formatDate(value)} ${meridiem} ${displayHour}:${minute}`;
}

function setStatus(element: HTMLElement, message: string, kind?: "success" | "error"): void {
  element.textContent = message;
  element.hidden = !message;
  if (kind) element.dataset.kind = kind;
  else delete element.dataset.kind;
}

function infoRow(label: string, value: string): string {
  return `
        <div class="my-page-field">
          <span class="my-page-field__label">${escapeHtml(label)}</span>
          <p class="my-page-field__value">${escapeHtml(value)}</p>
        </div>`;
}

function head(active: Tab): string {
  return `
      <header class="settings-head my-page-head">
        <div class="my-page-tabs" role="tablist" aria-label="마이페이지">
          ${tabs().map((tab) => `
          <button
            class="my-page-tab"
            type="button"
            role="tab"
            data-tab="${tab.id}"
            aria-selected="${tab.id === active}"
            data-active="${tab.id === active}">${escapeHtml(tab.label)}</button>`).join("")}
        </div>
      </header>`;
}

function profilePanel(user: User): string {
  const joined = formatDateTime(user.createdAt);
  const region = `${user.province ?? ""} ${user.district ?? ""}`.trim();
  return `
      <div class="settings-card my-page-form">
        <h2 class="settings-card__title">내 정보</h2>
        ${infoRow("아이디", user.username)}
        ${infoRow("이름", user.name)}
        ${infoRow("소속", region || "소속 없음")}
        ${infoRow("계정 종류", "홍보물 제작 계정")}
        ${joined ? infoRow("가입일", joined) : ""}
        <p class="my-page-field__hint">
          이름과 소속은 가입할 때 정해지며 바꿀 수 없습니다. 고쳐야 한다면 관리자에게 문의해 주세요.
        </p>
      </div>

      <div class="settings-card my-page-form">
        <h2 class="settings-card__title">비밀번호 변경</h2>
        <p class="settings-card__desc">10~64자이면서 영어·숫자·특수문자를 각각 하나 이상 넣어 주세요.</p>
        <div class="my-page-actions">
          <button class="settings-card__cta" type="button" data-action="change-password">비밀번호 바꾸기</button>
        </div>
      </div>

      <div class="settings-card my-page-card--danger">
        <h2 class="settings-card__title">계정 탈퇴</h2>
        <p class="settings-card__desc">
          계정을 지우면 되돌릴 수 없습니다. 만든 홍보물은 지워지지 않고 남지만,
          제작자 표시가 "탈퇴한 회원"으로 바뀌어 다시 손댈 수 없습니다.
        </p>
        <div class="my-page-actions">
          <button class="my-page-danger" type="button" data-account-action="withdraw">계정 탈퇴하기</button>
        </div>
      </div>`;
}

/**
 * 비밀번호 칸 위에 겹쳐 놓는 「보기」 단추.
 * ⚠️ label 밖에 둔다 — label 안의 button 은 라벨이 가리키는 칸이 무엇인지 흐린다.
 *    감싼 .my-page-password 가 단추 자리를 잡아준다.
 * ⚠️ auth 화면에도 같은 단추가 있지만 feature 를 넘어 가져다 쓰지 않는다(AGENTS.md).
 */
function passwordToggle(): string {
  return `<button
            class="my-page-password__toggle"
            type="button"
            data-password-toggle
            aria-pressed="false"
            aria-label="비밀번호 보기">보기</button>`;
}

/**
 * 비밀번호를 바꾸는 창. 자주 쓰는 일이 아니라 카드에 펼쳐 두면 자리만 차지한다.
 * 탈퇴가 확인 창을 띄우는 것과 같은 결로 맞춘다.
 */
function openPasswordDialog(): void {
  const dialog = document.createElement("dialog");
  dialog.className = "confirm-dialog password-dialog";
  dialog.innerHTML = `
      <form class="confirm-dialog__body" data-form="password">
        <h2 class="password-dialog__title">비밀번호 변경</h2>
        <p class="password-dialog__desc">10~64자이면서 영어·숫자·특수문자를 각각 하나 이상 넣어 주세요.</p>
        <div class="my-page-password">
          <label class="my-page-field">
            <span class="my-page-field__label">현재 비밀번호</span>
            <input class="my-page-field__input" type="password" name="currentPassword" autocomplete="current-password" required />
          </label>
          ${passwordToggle()}
        </div>
        <div class="my-page-password">
          <label class="my-page-field">
            <span class="my-page-field__label">새 비밀번호</span>
            <input class="my-page-field__input" type="password" name="newPassword" autocomplete="new-password" required />
          </label>
          ${passwordToggle()}
        </div>
        <div class="my-page-password">
          <label class="my-page-field">
            <span class="my-page-field__label">새 비밀번호 확인</span>
            <input class="my-page-field__input" type="password" name="confirmPassword" autocomplete="new-password" required />
          </label>
          ${passwordToggle()}
        </div>
        <p class="my-page-status" data-status="password" hidden role="status"></p>
        <div class="confirm-dialog__actions">
          <button type="button" class="confirm-dialog__cancel" data-action="close">취소</button>
          <button type="submit" class="settings-card__cta">바꾸기</button>
        </div>
      </form>`;

  const status = dialog.querySelector<HTMLElement>('[data-status="password"]')!;
  const form = dialog.querySelector<HTMLFormElement>("form")!;
  const submit = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  // 칸이 셋이라 각각에 붙이지 않고 창 하나에서 받는다. 누른 단추가 감싼 상자 안의 칸만 뒤집는다.
  dialog.addEventListener("click", (event) => {
    const button = event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>("[data-password-toggle]")
      : undefined;
    const input = button?.closest(".my-page-password")?.querySelector<HTMLInputElement>("input");
    if (!button || !input) return;
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    button.textContent = showing ? "보기" : "숨기기";
    button.setAttribute("aria-pressed", showing ? "false" : "true");
    button.setAttribute("aria-label", showing ? "비밀번호 보기" : "비밀번호 숨기기");
    // 치던 자리를 잃지 않게 커서를 끝으로 되돌린다. type 을 바꾸면 커서가 앞으로 튄다.
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  dialog.querySelector('[data-action="close"]')?.addEventListener("click", () => dialog.close());
  // 바깥을 눌러도 닫는다. 안쪽 클릭은 form에서 멈춘다.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    if (newPassword !== String(data.get("confirmPassword") ?? "")) {
      setStatus(status, "새 비밀번호와 확인이 서로 다릅니다.", "error");
      return;
    }
    submit.disabled = true;
    setStatus(status, "비밀번호를 바꾸고 있습니다.");
    try {
      await changePassword(currentPassword, newPassword);
      dialog.close();
      // 창이 닫힌 뒤라 결과는 화면 위 안내로 알린다.
      window.dispatchEvent(new CustomEvent("promhub:notice", { detail: { message: "비밀번호를 바꿨습니다." } }));
    } catch (error) {
      setStatus(status, error instanceof Error && error.message ? error.message : "요청을 처리하지 못했습니다.", "error");
    } finally {
      submit.disabled = false;
    }
  });

  document.body.append(dialog);
  dialog.showModal();
}

type KeysState = {
  loading: boolean;
  error?: string;
  keys?: StoredApiKeySummary[];
  /** 자리마다 마지막으로 알린 말. 저장·삭제 결과를 그 줄에만 남긴다. */
  status: Partial<Record<StoredApiKeySlot, { message: string; kind: "success" | "error" }>>;
  /**
   * 맡긴 키로 받아 온 모델 목록.
   * ⚠️ 키가 바뀌면 버린다 — 옛 키로 받은 목록에서 고르면 만들 때 그 모델이 없다.
   */
  models: Partial<Record<ModelSlot, { provider: string; list: { id: string; label: string }[] }>>;
  modelsLoading: Partial<Record<ModelSlot, boolean>>;
};

/** 숏폼은 고를 모델이 하나뿐이라 자리가 없다(model-catalog/types.ts). */
function isModelSlot(slot: StoredApiKeySlot): slot is ModelSlot {
  return slot === "copy" || slot === "cardNews";
}

/**
 * 맡겨 둔 키를 관리하는 탭.
 *
 * ⚠️⚠️ **키 자체는 절대 화면에 오지 않는다.** 서버가 돌려주지 않는다 — 제공자·끝 네 자리·
 *    맡긴 때만 온다(content-studio-api.ts:64). 그래서 「바꾸기」가 아니라 **새로 넣기**뿐이다.
 * ⚠️ 스튜디오에도 같은 자리가 있다. 여기서 바꾸면 `promhub:api-keys-changed` 로 알려
 *    그쪽이 다시 읽는다 — 안 그러면 이미 그려진 스튜디오가 옛 상태를 그대로 보여 준다.
 */
/**
 * 맡긴 키로 쓸 모델 고르개.
 *
 * ⚠️ **키를 맡긴 자리에만** 보인다. 키가 없으면 서버 기본 모델로 만들고, 그 목록은
 *    이 화면이 받아 올 길이 없다(서버 키는 내 것이 아니다).
 * ⚠️ 숏폼은 고를 것이 하나뿐이라 자리가 없다.
 * ⚠️ 고르면 바로 저장한다 — 홍보물 만들기의 고르개와 같은 방식이고, 저장은 공용 모듈이
 *    맡아 `promhub:model-changed` 까지 내보낸다. 그래서 저쪽 화면도 따라온다.
 */
function modelRow(slot: StoredApiKeySlot, saved: StoredApiKeySummary | undefined, state: KeysState): string {
  if (!saved || !isModelSlot(slot)) return "";
  if (state.modelsLoading[slot]) {
    return '<p class="my-page-key__models" data-loading="true">모델을 확인하고 있습니다…</p>';
  }
  const found = state.models[slot];
  if (!found || found.list.length === 0) return "";
  const now = loadStoredModel(slot);
  // 저장된 것이 지금 목록에 없으면 첫 번째로 돌아간다 — 목록은 키에 따라 달라진다(52절 (4) 규칙 ①).
  const ids = found.list.map((model) => model.id);
  const current = now?.scope === "key" && ids.includes(now.model) ? now.model : ids[0];
  return `
        <label class="my-page-key__models">
          <span>모델</span>
          <select data-key-model="${slot}" aria-label="${escapeHtml(slot === "copy" ? "문구" : "카드뉴스")} 모델">
            ${found.list.map((model) => `
            <option value="${escapeHtml(model.id)}"${model.id === current ? " selected" : ""}>${escapeHtml(model.label)}</option>`).join("")}
          </select>
        </label>`;
}

function keysPanel(state: KeysState): string {
  if (state.loading && !state.keys) {
    return '<div class="settings-card"><p class="settings-card__desc">맡겨 둔 키를 확인하고 있습니다…</p></div>';
  }
  if (state.error && !state.keys) {
    return `<div class="settings-card"><p class="settings-card__desc">${escapeHtml(state.error)}</p></div>`;
  }
  const stored = new Map((state.keys ?? []).map((key) => [key.slot, key]));
  return `
      <div class="settings-card">
        <h2 class="settings-card__title">AI 키</h2>
        <p class="settings-card__desc">맡겨 두면 홍보물을 만들 때마다 다시 넣지 않아도 됩니다. 키는 계정에 붙어 다른 컴퓨터에서도 그대로 쓰이고, <strong>한 번 맡기면 다시 볼 수 없습니다.</strong></p>
      </div>
      ${KEY_SLOTS.map((item) => {
    const saved = stored.get(item.slot);
    const status = state.status[item.slot];
    const providerName = saved ? (item.providers[saved.provider] ?? saved.provider) : "";
    /**
     * ⚠️ **상태 줄은 언제나 한 줄이다.** 예전에는 「맡긴 키 없음」 줄 아래에 결과 문구가
     *    한 줄 더 붙어, 맡기고 나면 카드가 갑자기 길어졌다. 둘은 같은 것을 말하므로
     *    **알릴 말이 있으면 그 자리를 대신 쓴다** — 높이가 변하지 않는다.
     */
    const state1 = status
      ? { text: status.message, kind: status.kind }
      : saved
        ? {
          text: `맡겨 둠 · ${providerName} · ••••${saved.hint}${formatDate(saved.updatedAt) ? ` · ${formatDate(saved.updatedAt)}` : ""}`,
          kind: "saved" as const,
        }
        : { text: "맡긴 키 없음 — 서버 기본 키로 만듭니다", kind: "none" as const };
    return `
      <div class="settings-card">
        <h2 class="settings-card__title">${escapeHtml(item.label)}</h2>
        <p class="settings-card__desc">${escapeHtml(item.note)}</p>
        <div class="my-page-key__row">
          <input class="my-page-key__input" type="password" autocomplete="off" spellcheck="false"
            data-key-input="${item.slot}" placeholder="발급받은 API 키 붙여넣기" aria-label="${escapeHtml(item.label)} API 키" />
          <button class="my-page-key__save" type="button" data-key-save="${item.slot}">맡기기</button>
          ${saved ? `<button class="my-page-key__forget" type="button" data-key-forget="${item.slot}">지우기</button>` : ""}
        </div>
        ${modelRow(item.slot, saved, state)}
        <p class="my-page-key__state" data-kind="${state1.kind}" role="status">${escapeHtml(state1.text)}</p>
      </div>`;
  }).join("")}`;
}

type SocialState = { loading: boolean; error?: string; accounts?: SocialAccount[] };

/**
 * SNS 연결 탭.
 *
 * ⚠️ **탭을 누르면 바로 목록이 보인다.** 예전에는 「계정 관리 열기」를 한 번 더 눌러야
 *    다이얼로그가 떴는데, 탭 자체가 이미 「여기서 관리한다」는 뜻이라 한 걸음이 남았다.
 * ⚠️ 목록과 연결·해제 처리는 성과 화면과 **한 벌을 나눠 쓴다**(social-accounts-panel.ts).
 *    여기서 다시 만들면 한쪽만 고쳐지는 자리가 생긴다(40절).
 * ⚠️ 목록을 받아 오는 것은 성과 쪽이 맡는다 — 계정만 주는 서버 자리가 따로 없고,
 *    성과가 이미 받아 두고 `promhub:social-accounts-loaded` 로 알린다.
 */
function socialPanel(state: SocialState): string {
  const head = `
      <div class="settings-card">
        <h2 class="settings-card__title">SNS 연결</h2>
        <p class="settings-card__desc">연결하면 배포한 글의 조회수와 좋아요가 성과 화면에 채워집니다. 연결하지 않아도 홍보물을 만드는 데에는 지장이 없습니다.</p>
      </div>`;
  if (!state.accounts) {
    return `${head}
      <div class="settings-card">
        <p class="settings-card__desc">${escapeHtml(state.error ?? "SNS 계정을 확인하고 있습니다…")}</p>
      </div>`;
  }
  return `${head}
      <div class="settings-card my-page-social">
        <p class="settings-card__desc">${escapeHtml(socialAccountsNotice(state.accounts))}</p>
        ${socialAccountsMarkup(state.accounts)}
      </div>`;
}

function signedOutMarkup(): string {
  return `
    <section class="settings-page" aria-labelledby="my-page-title">
      <header class="settings-head">
        <h1 class="settings-head__title" id="my-page-title">마이페이지</h1>
      </header>
      <div class="settings-card">
        <h2 class="settings-card__title">로그인이 필요합니다</h2>
        <p class="settings-card__desc">내 정보를 보려면 먼저 로그인해 주세요.</p>
        <button class="settings-card__cta" type="button" data-screen="login">로그인하러 가기</button>
      </div>
    </section>`;
}

export function mountMyPage(root: HTMLElement): void {
  let tab: Tab = "profile";
  const keys: KeysState = { loading: false, status: {}, models: {}, modelsLoading: {} };
  const social: SocialState = { loading: false };

  const errorMessage = (error: unknown): string =>
    error instanceof Error && error.message ? error.message : "요청을 처리하지 못했습니다.";

  const render = (): void => {
    const user = getCurrentUser();
    if (!user) {
      root.innerHTML = signedOutMarkup();
      return;
    }
    root.innerHTML = `
    <section class="settings-page" aria-labelledby="my-page-title">
      <h1 class="my-page-title--hidden" id="my-page-title">마이페이지</h1>
      ${head(tab)}
      ${tab === "profile" ? profilePanel(user)
      : tab === "keys" ? keysPanel(keys)
        : socialPanel(social)}
    </section>`;
    // 목록을 다시 그릴 때마다 누름 처리를 새로 건다 — innerHTML 이 앞의 것을 지운다.
    if (tab === "social" && social.accounts) {
      const panel = root.querySelector<HTMLElement>(".my-page-social");
      if (panel) bindSocialAccountActions(panel, () => loadSocial(true));
    }
  };

  /**
   * SNS 계정 목록을 성과 화면에 부탁한다.
   *
   * ⚠️ 계정만 주는 서버 자리가 따로 없다 — 성과가 받는 묶음 안에 들어 있다. 여기서 따로
   *    부르면 같은 것을 두 번 받으므로, 성과에 「받아 달라」고 하고 그 결과를 받아 쓴다.
   */
  const loadSocial = (force = false): void => {
    if (social.loading) return;
    if (social.accounts && !force) return;
    social.loading = true;
    social.error = undefined;
    render();
    window.dispatchEvent(new CustomEvent("promhub:social-accounts-request"));
  };

  /**
   * 맡긴 키로 쓸 수 있는 모델 목록을 받아 온다.
   *
   * ⚠️ **이미 받아 둔 것이 있으면 다시 안 받는다.** 바깥 AI 제공자를 부르는 요청이라
   *    탭을 열 때마다 부르면 값이 비싸다. 키가 바뀌면 `keys.models` 를 비워 다시 받게 한다.
   * ⚠️ 실패해도 조용히 넘긴다 — 키는 멀쩡히 맡겨져 있고, 모델은 안 고르면 서버가 기본값을 쓴다.
   */
  const loadModels = (slot: ModelSlot): void => {
    if (keys.models[slot] || keys.modelsLoading[slot]) return;
    keys.modelsLoading[slot] = true;
    render();
    void lookupModels(slot)
      .then((result) => {
        keys.models[slot] = { provider: result.provider, list: result.models };
      })
      .catch(() => { /* 모델을 못 받아도 키는 그대로 쓴다 */ })
      .finally(() => { keys.modelsLoading[slot] = false; render(); });
  };

  /** 맡긴 자리마다 모델 목록을 채운다. */
  const loadModelsForStored = (): void => {
    for (const key of keys.keys ?? []) {
      if (isModelSlot(key.slot)) loadModels(key.slot);
    }
  };

  /** 맡긴 키는 탭을 처음 열 때 한 번 받아 온다. 개수를 머리에 안 띄우므로 미리 받지 않는다. */
  const loadKeys = (force = false): void => {
    if (keys.loading) return;
    if (keys.keys && !force) return;
    keys.loading = true;
    keys.error = undefined;
    render();
    void fetchStoredApiKeys()
      .then((loaded) => { keys.keys = loaded; })
      .catch((error) => { keys.error = errorMessage(error); })
      .finally(() => { keys.loading = false; render(); loadModelsForStored(); });
  };

  /**
   * 키를 바꿨다고 알린다.
   *
   * ⚠️ 스튜디오는 **화면을 옮겨도 다시 그려지지 않는다** — 시작할 때 한 번 mount 하고
   *    숨겼다 보였다 할 뿐이다(main.ts:952). 알리지 않으면 여기서 키를 지워도
   *    스튜디오는 계속 「맡겨 둠」으로 보인다. `promhub:auth-changed` 와 같은 방식이다.
   */
  const announceKeyChange = (): void => {
    window.dispatchEvent(new CustomEvent("promhub:api-keys-changed", { detail: { source: "my-page" } }));
  };

  render();

  /**
   * 모델을 고르면 바로 저장한다 — 홍보물 만들기의 고르개와 같은 방식이다.
   *
   * ⚠️ `change` 는 버블링하지만 `click` 위임으로는 안 잡힌다. 따로 단다.
   * ⚠️ 저장은 공용 모듈이 맡는다(52절 (4)). `promhub:model-changed` 까지 내보내므로
   *    홍보물 만들기 화면의 고르개도 따라온다 — 두 벌로 만들지 않는다.
   */
  root.addEventListener("change", (event) => {
    const select = event.target instanceof HTMLSelectElement ? event.target : undefined;
    const slot = select?.dataset.keyModel;
    if (!select || (slot !== "copy" && slot !== "cardNews")) return;
    const found = keys.models[slot];
    if (!found) return;
    storeModel(slot, { scope: "key", provider: found.provider, model: select.value });
    keys.status[slot] = { message: `모델을 ${select.value} 로 바꿨습니다.`, kind: "success" };
    render();
  });

  root.addEventListener("click", async (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    const nextTab = target.closest<HTMLElement>("[data-tab]")?.dataset.tab;
    if (isTab(nextTab)) {
      tab = nextTab;
      /**
       * ⚠️ 탭을 다시 열면 지난 결과 문구를 지운다. 상태 줄 하나를 「맡긴 키」와 결과가
       *    나눠 쓰므로(높이를 안 늘리려고), 안 지우면 **「맡겼습니다」가 영영 남아**
       *    맡긴 제공자와 끝 네 자리를 다시는 볼 수 없다.
       */
      if (tab === "keys") keys.status = {};
      render();
      // ⚠️ 늘 다시 읽는다(force). 홍보물 만들기에서 지우고 왔을 수 있는데, 한 번 받고
      //    말면 지운 키가 여기서는 「맡겨 둠」으로 남는다 — 요청이 가벼워 매번 받는다.
      if (tab === "keys") loadKeys(true);
      // ⚠️ 키와 같은 이유로 늘 다시 받는다 — 성과 화면에서 연결·해제했을 수 있다.
      if (tab === "social") loadSocial(true);
      return;
    }

    const saveSlot = target.closest<HTMLElement>("[data-key-save]")?.dataset.keySave as StoredApiKeySlot | undefined;
    if (saveSlot) {
      const input = root.querySelector<HTMLInputElement>(`[data-key-input="${saveSlot}"]`);
      const apiKey = input?.value.trim() ?? "";
      if (!apiKey) {
        keys.status[saveSlot] = { message: "맡길 키를 넣어 주세요.", kind: "error" };
        render();
        return;
      }
      keys.status[saveSlot] = { message: "키를 확인하고 있습니다…", kind: "success" };
      render();
      try {
        /**
         * ⚠️ **제공자를 고르게 하지 않는다 — 키를 보고 가린다**(홍보물 만들기와 같은 방식).
         *    서버가 키 앞머리로 판별하고(`detectCopyProvider`), 겸사겸사 그 키가 실제로
         *    되는지도 확인된다 — 안 되는 키를 맡아 두고 만들 때 처음 알게 되는 일이 없다.
         * ⚠️ 숏폼은 `lookupModels` 가 받는 자리가 아니다(문구·카드뉴스만). 제공자가
         *    Shotstack 하나뿐이라 가릴 것이 없으므로 그대로 맡긴다.
         */
        const provider = saveSlot === "shortForm"
          ? "shotstack"
          : (await lookupModels(saveSlot, apiKey)).provider;
        const saved = await storeApiKeyOnServer(saveSlot, provider, apiKey);
        keys.keys = [...(keys.keys ?? []).filter((key) => key.slot !== saveSlot), saved];
        // ⚠️ 새 키로 받은 목록이어야 한다 — 옛 목록에서 고르면 만들 때 그 모델이 없다.
        if (isModelSlot(saveSlot)) delete keys.models[saveSlot];
        keys.status[saveSlot] = { message: "맡겼습니다. 이제 이 키로 만듭니다.", kind: "success" };
        announceKeyChange();
        if (isModelSlot(saveSlot)) loadModels(saveSlot);
      } catch (error) {
        keys.status[saveSlot] = { message: errorMessage(error), kind: "error" };
      }
      render();
      return;
    }

    const forgetSlot = target.closest<HTMLElement>("[data-key-forget]")?.dataset.keyForget as StoredApiKeySlot | undefined;
    if (forgetSlot) {
      keys.status[forgetSlot] = { message: "지우는 중입니다…", kind: "success" };
      render();
      try {
        await deleteStoredApiKey(forgetSlot);
        keys.keys = (keys.keys ?? []).filter((key) => key.slot !== forgetSlot);
        if (isModelSlot(forgetSlot)) delete keys.models[forgetSlot];
        keys.status[forgetSlot] = { message: "지웠습니다. 서버 기본 키로 만듭니다.", kind: "success" };
        announceKeyChange();
      } catch (error) {
        keys.status[forgetSlot] = { message: errorMessage(error), kind: "error" };
      }
      render();
      return;
    }

    const screen = target.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
      return;
    }

    if (target.closest('[data-action="change-password"]')) {
      openPasswordDialog();
      return;
    }

    // 탈퇴는 data-account-action을 달아 두어 계정 메뉴와 같은 처리를 탄다(main.ts).
  });

  /**
   * 같은 사람의 값만 바뀐 것과 사람이 바뀐 것을 가른다.
   * 안 가르면 로그인 정보가 갱신될 때마다 보던 탭에서 튕겨 나간다.
   */
  let shownUserId = getCurrentUser()?.id;
  window.addEventListener("promhub:auth-changed", () => {
    const nextUserId = getCurrentUser()?.id;
    if (nextUserId === shownUserId) {
      render();
      return;
    }
    shownUserId = nextUserId;
    /**
     * ⚠️ 계정이 바뀌면 앞 계정의 것을 그대로 보여주면 안 된다.
     *    키는 **키 자체는 안 내려오지만 제공자와 끝 네 자리가 내려온다** — 한 컴퓨터를
     *    나눠 쓸 때 앞사람이 무엇을 어디에 맡겼는지가 보이면 안 된다.
     *    스튜디오가 같은 이유로 같은 일을 한다(content-studio.ts 의 applyStoredApiKeys).
     */
    keys.keys = undefined;
    keys.error = undefined;
    keys.status = {};
    keys.models = {};
    social.accounts = undefined;
    social.error = undefined;
    social.loading = false;
    tab = "profile";
    render();
  });

  /**
   * 성과가 받아 온 계정 목록. 「SNS 연결」 탭이 이것으로 그린다.
   * ⚠️ 다른 화면에서 연결·해제가 일어나도 이 신호가 오므로 여기도 따라 새로워진다.
   */
  /**
   * 홍보물 만들기에서 키를 맡기거나 지웠을 때.
   *
   * ⚠️ 이 화면은 숨어 있어도 살아 있다 — 알림을 안 받으면 **저쪽에서 지운 키가 여기서는
   *    「맡겨 둠」으로 남는다**(실측). 보고 있으면 바로 다시 읽고, 아니면 다음에 열 때 받도록 비운다.
   * ⚠️ 제가 보낸 것은 건너뛴다. 이미 손에 든 값으로 화면을 고쳤다.
   */
  /**
   * 홍보물 만들기에서 모델을 바꿨을 때.
   *
   * ⚠️ 고르개는 그릴 때마다 `loadStoredModel` 을 읽으므로 **다시 그리기만 하면 된다.**
   * ⚠️ 값이 이미 같으면 아무것도 안 한다 — **이것이 고리를 끊는 자리다.** 이 화면에서
   *    고르면 `storeModel` 이 같은 신호를 쏘고 그것을 여기서 다시 받는다(스튜디오도 같은 가드를 쓴다).
   */
  /**
   * 바깥에서 「이 탭을 열어 달라」고 할 때. 지금은 SNS OAuth 가 돌아올 때 쓴다(main.ts).
   *
   * ⚠️ 돌아온 사람은 **방금 연결한 결과를 보러** 온 것이라 「내 정보」가 아니라 그 탭이어야 한다.
   * ⚠️ 계정 목록을 다시 받는다(force) — 방금 연결한 것이 목록에 들어와야 한다.
   */
  window.addEventListener("promhub:my-page-tab", (event) => {
    const next = (event as CustomEvent<{ tab?: unknown }>).detail?.tab;
    if (typeof next !== "string" || !isTab(next)) return;
    tab = next;
    if (tab === "keys") keys.status = {};
    render();
    if (tab === "keys") loadKeys(true);
    if (tab === "social") loadSocial(true);
  });

  window.addEventListener("promhub:model-changed", (event) => {
    const { slot } = (event as CustomEvent<{ slot?: unknown }>).detail ?? {};
    if (slot !== "copy" && slot !== "cardNews") return;
    if (tab !== "keys") return;
    const select = root.querySelector<HTMLSelectElement>(`[data-key-model="${slot}"]`);
    const saved = loadStoredModel(slot);
    if (!select || !saved || select.value === saved.model) return;
    render();
  });

  window.addEventListener("promhub:api-keys-changed", (event) => {
    if ((event as CustomEvent<{ source?: string }>).detail?.source === "my-page") return;
    keys.keys = undefined;
    keys.status = {};
    keys.models = {};
    if (tab === "keys") loadKeys(true);
  });

  /**
   * 다른 화면(성과)에서 연결하거나 해제했을 때.
   *
   * ⚠️ 「AI 키」와 **같은 구멍이었다** — 이 화면은 숨어 있어도 살아 있어서, 알림을 안 받으면
   *    해제한 계정이 여기서는 「연결됨」으로 남는다. 받아 둔 목록을 버리고 다시 받는다.
   * ⚠️ 이 탭에서 해제해도 이 신호가 나간다(social-accounts-panel.ts). 그때는 이어지는
   *    `loadSocial(true)` 와 겹치지만, 성과가 캐시를 비운 뒤라 한 번만 받아 온다.
   */
  window.addEventListener("promhub:social-accounts-changed", () => {
    social.accounts = undefined;
    if (tab === "social") loadSocial(true);
  });

  window.addEventListener("promhub:social-accounts-loaded", (event) => {
    const accounts = (event as CustomEvent<{ accounts?: SocialAccount[] }>).detail?.accounts;
    if (!Array.isArray(accounts)) return;
    social.accounts = accounts;
    social.error = undefined;
    social.loading = false;
    if (tab === "social") render();
  });
  window.addEventListener("promhub:social-accounts-failed", () => {
    social.loading = false;
    if (!social.accounts) social.error = "SNS 계정을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
    if (tab === "social") render();
  });
}
