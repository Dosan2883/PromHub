import { changePassword } from "../auth/auth-api";
import { getCurrentUser, setCurrentUser } from "../auth/auth-state";
import type { User } from "../auth/types";
import type { Post } from "../post-feed/types";
import { openPostDialog } from "../post-feed/post-feed";
import { setBookmark } from "../post-feed/bookmark-api";
import { fetchBookmarkedPosts, fetchMyPosts } from "./my-page-api";

type Tab = "profile" | "posts" | "bookmarks";

function tabs(): { id: Tab; label: string }[] {
  return [
    { id: "profile", label: "내 정보" },
    { id: "posts", label: "내 게시물" },
    { id: "bookmarks", label: "관심목록" },
  ];
}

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

function head(active: Tab, counts: Partial<Record<Tab, number>>): string {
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
            data-active="${tab.id === active}">${escapeHtml(tab.label)}${
            counts[tab.id] === undefined ? "" : ` <span class="my-page-tab__count">${counts[tab.id]}</span>`
          }</button>`).join("")}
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

function postCard(post: Post, kind: "posts" | "bookmarks"): string {
  const deployed = post.deployment;
  const thumb = post.media?.cardNewsImageUrl;
  return `
      <li class="my-post">
        ${thumb ? `<img class="my-post__thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" />` : `<span class="my-post__thumb my-post__thumb--empty" aria-hidden="true"></span>`}
        <div class="my-post__body">
          <span class="my-post__state" data-deployed="${Boolean(deployed)}">${deployed ? "배포됨" : "초안"}</span>
          <p class="my-post__title">${escapeHtml(post.title)}</p>
          <p class="my-post__meta">${escapeHtml(formatDateTime(post.createdAt))}${
            deployed ? ` · ${escapeHtml(deployed.channels.join(" · "))}` : ""
          }</p>
        </div>
        <div class="my-post__actions">
          <button class="my-post__open" type="button" data-open="${escapeHtml(post.id)}">자세히 보기</button>
          ${kind === "bookmarks" ? `<button class="my-post__unbookmark" type="button" data-unbookmark="${escapeHtml(post.id)}">관심 취소</button>` : ""}
        </div>
      </li>`;
}

type ListState = { loading: boolean; error?: string; posts?: Post[] };

type EmptyCopy = { title: string; desc: string; screen: string; cta: string };

const EMPTY_COPY: Record<"posts" | "bookmarks", EmptyCopy> = {
  posts: {
    title: "아직 만든 홍보물이 없습니다",
    desc: "홍보물 만들기에서 첫 홍보물을 만들어 보세요.",
    screen: "studio",
    cta: "홍보물 만들기로 이동",
  },
  bookmarks: {
    title: "아직 관심에 담은 홍보물이 없습니다",
    desc: "피드에서 마음에 드는 홍보물을 관심에 담아 보세요.",
    screen: "feed",
    cta: "홍보물 피드로 이동",
  },
};

function listPanel(kind: "posts" | "bookmarks", state: ListState): string {
  if (state.loading) {
    return `<div class="settings-card"><p class="settings-card__desc">불러오고 있습니다.</p></div>`;
  }
  if (state.error) {
    return `<div class="settings-card"><p class="settings-card__desc">${escapeHtml(state.error)}</p></div>`;
  }
  const posts = state.posts ?? [];
  if (!posts.length) {
    const copy = EMPTY_COPY[kind];
    return `
      <div class="settings-card">
        <h2 class="settings-card__title">${escapeHtml(copy.title)}</h2>
        <p class="settings-card__desc">${escapeHtml(copy.desc)}</p>
        <button class="settings-card__cta" type="button" data-screen="${escapeHtml(copy.screen)}">${escapeHtml(copy.cta)}</button>
      </div>`;
  }
  return `<ul class="my-post-list">${posts.map((post) => postCard(post, kind)).join("")}</ul>`;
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
  const lists: Record<"posts" | "bookmarks", ListState> = {
    posts: { loading: false },
    bookmarks: { loading: false },
  };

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
      ${head(tab, {
        posts: lists.posts.posts?.length,
        // 목록을 받기 전에도 개수는 로그인 정보에 들어 있다. 받은 뒤에는 그쪽이 더 정확하다 —
        // 지워진 글을 가리키는 id가 남아 있으면 목록에서는 빠지기 때문이다.
        bookmarks: lists.bookmarks.posts?.length ?? user.bookmarks?.length ?? 0,
      })}
      ${tab === "profile" ? profilePanel(user) : listPanel(tab, lists[tab])}
    </section>`;
  };

  /** 목록은 탭을 처음 열 때 한 번만 받아 온다. */
  const loadList = (kind: "posts" | "bookmarks"): void => {
    const state = lists[kind];
    if (state.loading || state.posts) return;
    state.loading = true;
    state.error = undefined;
    render();
    const request = kind === "posts" ? fetchMyPosts() : fetchBookmarkedPosts();
    void request
      .then((loaded) => { state.posts = loaded; })
      .catch((error) => { state.error = errorMessage(error); })
      .finally(() => { state.loading = false; render(); });
  };

  render();
  // 탭을 열기 전에도 개수가 보이도록 내 게시물은 미리 받아 둔다.
  // 관심 개수는 로그인 정보에 있어 따로 받지 않는다.
  loadList("posts");

  root.addEventListener("click", async (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    if (!target) return;

    const nextTab = target.closest<HTMLElement>("[data-tab]")?.dataset.tab;
    if (nextTab === "profile" || nextTab === "posts" || nextTab === "bookmarks") {
      tab = nextTab;
      render();
      if (tab !== "profile") loadList(tab);
      return;
    }

    const screen = target.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) {
      window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
      return;
    }

    // 관심 취소는 목록에서 바로 뺀다. 자세히 보기를 거치지 않아도 되게 한다.
    const unbookmarkButton = target.closest<HTMLElement>("[data-unbookmark]");
    const unbookmarkId = unbookmarkButton?.dataset.unbookmark;
    if (unbookmarkButton && unbookmarkId) {
      unbookmarkButton.setAttribute("disabled", "");
      try {
        const bookmarks = await setBookmark(unbookmarkId, false);
        const user = getCurrentUser();
        // 목록을 다시 받지 않고 여기서 빼면 화면이 깜빡이지 않는다.
        lists.bookmarks.posts = lists.bookmarks.posts?.filter((item) => item.id !== unbookmarkId);
        if (user) setCurrentUser({ ...user, bookmarks });
        render();
      } catch (error) {
        unbookmarkButton.removeAttribute("disabled");
        window.dispatchEvent(new CustomEvent("promhub:notice", { detail: { message: errorMessage(error) } }));
      }
      return;
    }

    const openId = target.closest<HTMLElement>("[data-open]")?.dataset.open;
    const post = openId
      ? [...(lists.posts.posts ?? []), ...(lists.bookmarks.posts ?? [])].find((item) => item.id === openId)
      : undefined;
    if (post) {
      openPostDialog(post);
      return;
    }

    if (target.closest('[data-action="change-password"]')) {
      openPasswordDialog();
      return;
    }

    // 탈퇴는 data-account-action을 달아 두어 계정 메뉴와 같은 처리를 탄다(main.ts).
  });

  /**
   * 관심을 담고 빼는 것도 로그인 정보를 갱신하므로 이 신호가 온다.
   * 사람이 바뀐 것과 같은 사람의 값이 바뀐 것을 가르지 않으면,
   * 관심을 누를 때마다 보던 탭에서 튕겨 나간다.
   */
  let shownUserId = getCurrentUser()?.id;
  window.addEventListener("promhub:auth-changed", () => {
    const nextUserId = getCurrentUser()?.id;
    if (nextUserId === shownUserId) {
      render();
      return;
    }
    shownUserId = nextUserId;
    // 계정이 바뀌면 앞 계정의 목록을 그대로 보여주면 안 된다.
    lists.posts = { loading: false };
    lists.bookmarks = { loading: false };
    tab = "profile";
    render();
    loadList("posts");
  });

  /** 목록을 비우고 지금 필요한 것만 다시 받는다. */
  const refresh = (kinds: ("posts" | "bookmarks")[]): void => {
    for (const kind of kinds) lists[kind] = { loading: false };
    render();
    if (kinds.includes("posts")) loadList("posts");
    if (kinds.includes("bookmarks") && tab === "bookmarks") loadList("bookmarks");
  };

  /**
   * 홍보물을 새로 저장하면 목록이 한 건 늘어난다. 한 번 받은 뒤로 다시 받지 않으면
   * 스튜디오에서 만들고 와도 옛 개수가 그대로 남는다. 피드도 같은 신호로 다시 불러온다.
   */
  window.addEventListener("promhub:post-saved", () => refresh(["posts"]));

  /**
   * 화면을 열 때도 다시 받는다. 신호 하나를 놓치면 옛 목록이 그대로 남는데,
   * 요청이 가벼워 그 위험을 안고 갈 이유가 없다.
   */
  window.addEventListener("promhub:navigate", (event) => {
    const screen = (event as CustomEvent<{ screen?: string }>).detail?.screen;
    if (screen === "my-page") refresh(["posts", "bookmarks"]);
  });

  /** 관심을 끄면 관심목록에 남아 있으면 안 되므로, 다음에 열 때 다시 받도록 비운다. */
  window.addEventListener("promhub:bookmark-changed", () => refresh(["bookmarks"]));
}
