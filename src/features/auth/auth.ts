import type { Region, UserRole } from "./types";
import { fetchRegions, login, logoutOnPageExit, signup } from "./auth-api";
import {
  getCurrentUser,
  isLoginPersistenceEnabled,
  isSocialOAuthReturnPending,
  markSocialOAuthReturnPending,
  setCurrentUser,
  setLoginPersistence,
} from "./auth-state";

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function districtOptions(regions: Region[], province: string | undefined): string {
  const region = regions.find((entry) => entry.province === province);
  if (!region) return '<option value="">시/도를 먼저 선택하세요</option>';
  return region.districts.map((district) => `<option value="${escapeHtml(district)}">${escapeHtml(district)}</option>`).join("");
}

/** 영어·숫자·특수문자만 허용, 8~15자. 서버 쪽 USERNAME_PATTERN과 규칙을 맞춰야 한다. */
const USERNAME_PATTERN = "[A-Za-z0-9!@#$%^&*()_+={}|;:,.<>/?~-]{8,15}";
/** 10~64자이면서 영어·숫자·특수문자를 각각 최소 1개 이상 포함. 서버 쪽 PASSWORD_PATTERN과 규칙을 맞춰야 한다. */
const PASSWORD_PATTERN = "(?=.*[A-Za-z])(?=.*[0-9])(?=.*[!@#$%^&*()_+={}|;:,.<>/?~-]).{10,64}";

const USERNAME_REGEX = new RegExp(`^${USERNAME_PATTERN}$`);
const PASSWORD_REGEX = new RegExp(`^${PASSWORD_PATTERN}$`);

/** 후보를 한 화면에 담아 훑을 수 있는 수. 넘치면 더 입력해 좁히도록 안내한다. */
const REGION_RESULT_LIMIT = 6;

type RegionMatch = { province: string; district: string };

/**
 * 지자체 검색. 시/군/구 이름으로도, 시·도 이름으로도 찾을 수 있다.
 * 이름이 앞에서부터 맞는 항목을 먼저 보여 준다 — "고창"으로 고창군이 위에 오게.
 * 돌려주는 값은 region-data.ts의 문자열 그대로라 서버의 isValidRegion을 그대로 통과한다.
 */
function searchRegions(regions: Region[], query: string): { matches: RegionMatch[]; total: number } {
  const keyword = query.trim();
  if (!keyword) return { matches: [], total: 0 };

  const found: Array<RegionMatch & { rank: number }> = [];
  for (const region of regions) {
    for (const district of region.districts) {
      const byDistrict = district.indexOf(keyword);
      const byProvince = region.province.indexOf(keyword);
      if (byDistrict < 0 && byProvince < 0) continue;
      // 시/군/구가 앞에서 맞으면 0, 중간이면 1, 시·도로만 걸리면 2.
      const rank = byDistrict === 0 ? 0 : byDistrict > 0 ? 1 : 2;
      found.push({ province: region.province, district, rank });
    }
  }

  found.sort((a, b) => a.rank - b.rank || a.district.localeCompare(b.district, "ko"));
  return { matches: found.slice(0, REGION_RESULT_LIMIT), total: found.length };
}

/**
 * 이미 로그인한 사람이 이 화면에 들어온 경우.
 * 네비게이션에서 잘못 눌렀거나 뒤로 가기로 돌아온 것이라 로그인 폼은 소용이 없다.
 * 지금 누구로 들어와 있는지 보여 주고, 계정을 바꾸려는 사람은 그 자리에서 로그아웃한다.
 * 로그아웃 버튼은 셸(main.ts)이 이미 [data-account-action]으로 처리하므로 그 계약을 그대로 쓴다.
 */
function signedInPanel(user: NonNullable<ReturnType<typeof getCurrentUser>>): string {
  const region = user.province && user.district ? `${user.province} ${user.district}` : "";
  return `
    <section class="auth auth--single" aria-labelledby="auth-title">
      <div class="auth__panel">
        <div class="auth-signed">
          <span class="auth-signed__avatar" aria-hidden="true">${escapeHtml([...user.name][0] ?? "·")}</span>
          <h1 class="auth__title" id="auth-title">이미 로그인되어 있습니다</h1>
          <p class="auth-signed__name">${escapeHtml(user.name)}</p>
          ${region ? `<p class="auth-signed__region">${escapeHtml(region)}</p>` : ""}
          <p class="auth-signed__role">${user.role === "creator" ? "홍보물 제작 계정" : "일반 계정"}</p>
          <p class="auth-signed__hint">다른 계정으로 들어가려면 먼저 로그아웃하세요.</p>
          <div class="auth-signed__actions">
            <button class="auth__submit" type="button" data-screen="home">홈으로</button>
            <button class="auth-signed__logout" type="button" data-account-action="logout">로그아웃</button>
          </div>
        </div>
      </div>
    </section>`;
}

/**
 * 심사·시연용 체험 계정. 홍보물 만들기는 제작 계정만 들어갈 수 있어,
 * 가입을 거쳐야 핵심 기능을 볼 수 있으면 첫 관문에서 막힌다.
 * 계정 종류에 따라 화면이 달라지는 것이 이 서비스의 설계라 두 계정을 모두 안내하되,
 * 제작 계정이 먼저 볼 것이므로 앞에 두고 일반 계정은 곁들이는 정도로 둔다.
 */
const DEMO_ACCOUNTS: Array<{ username: string; password: string; label: string; note: string; primary: boolean }> = [
  {
    username: "hongbo1234",
    password: "hongbo0012@",
    label: "홍보물 제작 계정",
    note: "홍보물을 만들 수 있는 계정입니다. 전북특별자치도 전주시 소속입니다.",
    primary: true,
  },
  {
    username: "ilban3456",
    password: "ilban5678!",
    label: "일반 계정",
    note: "만들어진 홍보물만 볼 수 있는 계정입니다.",
    primary: false,
  },
];

function demoAccounts(): string {
  return `
          <div class="demo-accounts">
            <p class="demo-accounts__title">체험 계정</p>
            ${DEMO_ACCOUNTS.map((account) => `
            <button
              class="demo-account"
              type="button"
              data-demo-username="${escapeHtml(account.username)}"
              data-demo-password="${escapeHtml(account.password)}"
              data-primary="${account.primary}"
              aria-label="${escapeHtml(account.label)} 자격을 입력칸에 채우기">
              <span class="demo-account__label">${escapeHtml(account.label)}</span>
              <span class="demo-account__credential">${escapeHtml(account.username)} / ${escapeHtml(account.password)}</span>
              <span class="demo-account__note">${escapeHtml(account.note)}</span>
            </button>`).join("")}
            <p class="demo-accounts__hint">누르면 입력칸에 채워집니다.</p>
          </div>`;
}

function render(root: HTMLElement, regions: Region[]): void {
  const user = getCurrentUser();
  if (user) {
    root.innerHTML = signedInPanel(user);
    return;
  }
  root.innerHTML = `
    <section class="auth" aria-labelledby="auth-title">
      <!--
        서비스 자랑이 아니라 "나는 어느 계정으로 무엇을 할 수 있나"에 답한다.
        로그인 탭과 회원가입 탭이 같은 내용을 쓴다 — 탭을 옮길 때 왼쪽 절반이
        다시 그려지면 시선이 폼에서 떨어진다.
        브랜드 줄은 두지 않는다. 바로 위 네비게이션이 이미 PromHub를 달고 있다.
      -->
      <aside class="auth__intro">
        <h2 class="auth__intro-title">나는 어느 쪽인가요?</h2>
        <ul class="auth__guide">
          <li class="auth__guide-item">
            <p class="auth__guide-case">지자체에서 홍보를 맡고 있습니다</p>
            <p class="auth__guide-answer">홍보물 제작 계정으로 가입하세요.</p>
            <p class="auth__guide-detail">주제만 입력하면 카드뉴스·숏폼·문구가 한 번에 만들어지고, 채널별로 내보낼 수 있습니다. 가입할 때 소속 지자체를 고릅니다.</p>
          </li>
          <li class="auth__guide-item">
            <p class="auth__guide-case">관광지 정보를 찾고 있습니다</p>
            <p class="auth__guide-answer">일반 계정으로 가입하세요.</p>
            <p class="auth__guide-detail">전국 지자체가 만든 홍보물을 피드에서 볼 수 있습니다.</p>
          </li>
          <li class="auth__guide-item">
            <p class="auth__guide-case">그냥 둘러보려고 합니다</p>
            <p class="auth__guide-answer auth__guide-answer--open">로그인 없이 바로 보실 수 있습니다.</p>
          </li>
        </ul>
      </aside>
      <div class="auth__panel">
        <div class="auth__tabs" role="tablist">
          <button class="auth__tab auth__tab--active" type="button" data-tab="login" role="tab" aria-selected="true">로그인</button>
          <button class="auth__tab" type="button" data-tab="signup" role="tab" aria-selected="false">회원가입</button>
        </div>

        <form class="auth__form" data-form="login">
          <h1 class="auth__title" id="auth-title">PromHub 로그인</h1>
          <label class="auth__field">
            <span>아이디</span>
            <input type="text" name="username" autocomplete="username" required />
          </label>
          <label class="auth__field">
            <span>비밀번호</span>
            <input type="password" name="password" autocomplete="current-password" required />
          </label>
          <label class="auth__remember">
            <input type="checkbox" name="keepSignedIn" />
            <span>
              <strong>로그인 상태 유지</strong>
              <small>체크하지 않으면 페이지를 나갈 때 로그아웃됩니다.</small>
            </span>
          </label>
          <p class="auth__error" role="alert" hidden></p>
          <button class="auth__submit" type="submit">로그인</button>
          ${demoAccounts()}
        </form>

        <form class="auth__form" data-form="signup" hidden>
          <h1 class="auth__title">회원가입</h1>
          <label class="auth__field">
            <span>이름</span>
            <input type="text" name="name" autocomplete="name" required maxlength="50" />
          </label>
          <label class="auth__field">
            <span>아이디</span>
            <small class="auth__hint">8~15자 · 영어, 숫자, 특수문자 사용 가능 (조합 자유)</small>
            <input
              type="text"
              name="username"
              autocomplete="username"
              required
              minlength="8"
              maxlength="15"
              title="영어, 숫자, 특수문자로 8~15자" />
          </label>
          <label class="auth__field">
            <span>비밀번호</span>
            <small class="auth__hint">10~64자 · 영어, 숫자, 특수문자를 각각 1개 이상 포함</small>
            <input
              type="password"
              name="password"
              autocomplete="new-password"
              required
              minlength="10"
              maxlength="64"
              title="영어, 숫자, 특수문자를 각각 1개 이상 포함한 10~64자" />
          </label>
          <!--
            진짜 <input type="radio">를 그대로 쓴다. 화살표 이동과 그룹 묶음이
            공짜로 따라온다. 눈에 보이는 동그라미는 옆의 span이 대신 그린다.
            기본 선택을 두지 않는다 — 어느 쪽을 고르느냐로 남은 폼의 모양이
            달라지는데 viewer가 미리 찍혀 있으면 그냥 지나치게 된다.
          -->
          <fieldset class="auth__role">
            <legend>계정 종류</legend>
            <div class="auth__role-cards">
              <label class="role-card">
                <input type="radio" name="role" value="creator" required />
                <span class="role-card__dot" aria-hidden="true"></span>
                <span class="role-card__body">
                  <span class="role-card__title">홍보물 제작 계정</span>
                  <span class="role-card__desc">지자체 담당자 · 홍보물을 만들고 성과를 봅니다</span>
                </span>
              </label>
              <label class="role-card">
                <input type="radio" name="role" value="viewer" required />
                <span class="role-card__dot" aria-hidden="true"></span>
                <span class="role-card__body">
                  <span class="role-card__title">일반 계정</span>
                  <span class="role-card__desc">관광객 · 만들어진 홍보물을 구경합니다</span>
                </span>
              </label>
            </div>
          </fieldset>
          <p class="auth__role-hint">계정 종류를 선택하면 다음 단계가 나타납니다.</p>
          <div class="auth__region" hidden>
            <!-- 서버는 이 두 값만 본다. 검색으로 고르든 시·도부터 훑든 여기에 담긴다. -->
            <input type="hidden" name="province" value="" />
            <input type="hidden" name="district" value="" />

            <div class="region-picker">
              <div class="auth__field">
                <label class="region-picker__label" for="region-search">소속 지자체</label>
                <small class="auth__hint">시·도를 몰라도 시/군/구 이름만으로 찾을 수 있습니다.</small>
                <input
                  class="region-picker__input"
                  id="region-search"
                  type="text"
                  role="combobox"
                  autocomplete="off"
                  aria-expanded="false"
                  aria-controls="region-listbox"
                  aria-autocomplete="list"
                  placeholder="지자체 이름을 입력하세요 (예: 고창)" />
              </div>
              <ul class="region-picker__list" id="region-listbox" role="listbox" aria-label="지자체 후보" hidden></ul>
              <p class="region-picker__more" hidden></p>
              <div class="region-picker__empty" hidden>
                <p class="region-picker__error" role="alert"></p>
                <p class="region-picker__tip">시/군/구 이름만 입력해 보세요. 읍·면 단위는 찾을 수 없습니다.</p>
                <button class="region-picker__fallback" type="button" data-region-action="browse">시·도부터 고르기</button>
              </div>
              <p class="region-picker__chosen" role="status" hidden></p>
            </div>

            <div class="region-browse" hidden>
              <label class="auth__field">
                <span>시/도</span>
                <select data-region-province>
                  <option value="">선택하세요</option>
                  ${regions.map((region) => `<option value="${escapeHtml(region.province)}">${escapeHtml(region.province)}</option>`).join("")}
                </select>
              </label>
              <label class="auth__field">
                <span>시/군/구</span>
                <select data-region-district disabled>
                  <option value="">시/도를 먼저 선택하세요</option>
                </select>
              </label>
              <button class="region-picker__fallback" type="button" data-region-action="search">이름으로 검색하기</button>
            </div>
          </div>
          <p class="auth__error" role="alert" hidden></p>
          <!-- 계정 종류를 고르기 전에는 잠가 둔다. 이유는 위 auth__role-hint가 말한다. -->
          <button class="auth__submit" type="submit" disabled>회원가입</button>
        </form>
      </div>
    </section>`;
}

export function mountAuth(root: HTMLElement): void {
  let regions: Region[] = [];

  window.addEventListener("promhub:social-oauth-starting", () => markSocialOAuthReturnPending());

  window.addEventListener("pagehide", (event) => {
    // pagehide는 탭을 닫을 때만 뜨는 게 아니다. 페이지가 bfcache로 들어갈 때도 뜨고,
    // 그때는 persisted가 true다. iOS Safari는 앱을 백그라운드로 보내거나 탭만 옮겨도
    // 이 경로를 타므로, 걸러 내지 않으면 잠깐 다른 앱을 봤다는 이유로 로그아웃된다.
    // 되살아날 페이지에서는 건너뛰고, 실제로 떠나는 경우에만 세션을 지운다.
    if (event.persisted) return;
    if (!getCurrentUser()) return;
    if (isLoginPersistenceEnabled()) return;
    if (isSocialOAuthReturnPending()) return;
    setCurrentUser(null);
    logoutOnPageExit();
  });

  const showTab = (tab: "login" | "signup"): void => {
    for (const button of root.querySelectorAll<HTMLElement>(".auth__tab")) {
      const isActive = button.dataset.tab === tab;
      button.classList.toggle("auth__tab--active", isActive);
      button.setAttribute("aria-selected", String(isActive));
    }
    for (const form of root.querySelectorAll<HTMLFormElement>(".auth__form")) {
      form.hidden = form.dataset.form !== tab;
    }
  };

  /** 오류난 입력칸에 표시를 붙이거나 뗀다. 화면 표시(data-error)와 보조기술 표시(aria-invalid)를 함께 움직인다. */
  const markField = (input: HTMLElement | null, on: boolean): void => {
    const field = input?.closest<HTMLElement>(".auth__field");
    if (!input || !field) return;
    if (on) {
      field.dataset.error = "true";
      input.setAttribute("aria-invalid", "true");
    } else {
      delete field.dataset.error;
      input.removeAttribute("aria-invalid");
    }
  };

  /**
   * selector를 주면 그 입력칸만 오류 상태가 된다. 서버가 어느 칸이 틀렸는지
   * 알려주지 않는 경우(회원가입 실패 등)에는 문장만 띄우고 칸은 건드리지 않는다.
   */
  const showError = (form: HTMLFormElement, message: string, selector?: string): void => {
    const errorElement = form.querySelector<HTMLElement>(".auth__error");
    if (!errorElement) return;
    errorElement.textContent = message;
    errorElement.hidden = false;
    if (selector) markField(form.querySelector<HTMLElement>(selector), true);
  };

  const clearError = (form: HTMLFormElement): void => {
    const errorElement = form.querySelector<HTMLElement>(".auth__error");
    if (errorElement) errorElement.hidden = true;
    for (const marked of form.querySelectorAll<HTMLElement>('.auth__field[data-error="true"]')) {
      markField(marked.querySelector<HTMLElement>("input, select"), false);
    }
  };

  /**
   * 제출 버튼을 여닫는 한 곳. 지금 거는 조건은 '계정 종류를 골랐는가' 하나뿐이다.
   *
   * 나머지 필수 항목까지 여기서 막지 않는다. 이름·아이디·비밀번호는 required와
   * minlength가 붙어 있어 눌렀을 때 브라우저가 어느 칸이 왜 비었는지 짚어 준다.
   * 버튼을 미리 잠그면 그 설명이 나올 자리가 사라진다.
   *
   * 제작 계정인데 지자체를 아직 안 고른 경우도 막지 않는다. 그건 칸이 이미 보이는
   * 상태라 제출해서 지적받으면 되고(작업 3의 오류 표시), 방금 계정 종류를 골라
   * 버튼이 열린 참에 곧바로 다시 잠기면 되돌아간 것처럼 읽힌다.
   * 계정 종류만 다른 이유는 그걸 고르기 전에는 남은 폼의 모양 자체가 정해지지 않아서다.
   */
  const syncSignupSubmit = (form: HTMLFormElement): void => {
    const submit = form.querySelector<HTMLButtonElement>(".auth__submit");
    const hint = form.querySelector<HTMLElement>(".auth__role-hint");
    const chosen = Boolean(form.querySelector<HTMLInputElement>('input[name="role"]:checked'));
    if (submit) submit.disabled = !chosen;
    if (hint) hint.hidden = chosen;
  };

  /** 검색 후보 중 지금 짚고 있는 항목. -1이면 아무것도 짚지 않은 상태다. */
  let activeIndex = -1;
  let matches: RegionMatch[] = [];

  const picker = (): HTMLElement | null => root.querySelector(".region-picker");
  const listbox = (): HTMLElement | null => root.querySelector(".region-picker__list");

  const setRegion = (province: string, district: string): void => {
    const provinceInput = root.querySelector<HTMLInputElement>('input[name="province"]');
    const districtInput = root.querySelector<HTMLInputElement>('input[name="district"]');
    const chosen = root.querySelector<HTMLElement>(".region-picker__chosen");
    if (provinceInput) provinceInput.value = province;
    if (districtInput) districtInput.value = district;
    if (chosen) {
      chosen.textContent = province ? `${province} ${district}` : "";
      chosen.hidden = !province;
    }
  };

  const closeList = (): void => {
    const list = listbox();
    const input = root.querySelector<HTMLElement>(".region-picker__input");
    if (list) list.hidden = true;
    input?.setAttribute("aria-expanded", "false");
    input?.removeAttribute("aria-activedescendant");
    activeIndex = -1;
  };

  const paintActive = (): void => {
    const list = listbox();
    if (!list) return;
    const options = Array.from(list.querySelectorAll<HTMLElement>(".region-picker__option"));
    options.forEach((option, index) => {
      option.dataset.active = String(index === activeIndex);
      option.setAttribute("aria-selected", String(index === activeIndex));
    });
    const input = root.querySelector<HTMLElement>(".region-picker__input");
    if (activeIndex >= 0) input?.setAttribute("aria-activedescendant", `region-option-${activeIndex}`);
    else input?.removeAttribute("aria-activedescendant");
  };

  const runSearch = (query: string): void => {
    const list = listbox();
    const more = root.querySelector<HTMLElement>(".region-picker__more");
    const empty = root.querySelector<HTMLElement>(".region-picker__empty");
    const error = root.querySelector<HTMLElement>(".region-picker__error");
    const input = root.querySelector<HTMLElement>(".region-picker__input");
    if (!list || !more || !empty || !error) return;

    const keyword = query.trim();
    const result = searchRegions(regions, keyword);
    matches = result.matches;
    activeIndex = -1;

    if (!keyword) {
      closeList();
      more.hidden = true;
      empty.hidden = true;
      markField(input, false);
      return;
    }

    if (matches.length === 0) {
      closeList();
      more.hidden = true;
      // 입력값을 지우지 않는다. 무엇을 쳤는지 보여 줘야 어디가 틀렸는지 알 수 있다.
      error.textContent = `'${keyword}'과 일치하는 지자체가 없습니다.`;
      empty.hidden = false;
      markField(input, true);
      return;
    }

    empty.hidden = true;
    markField(input, false);
    list.innerHTML = matches.map((match, index) => `
      <li class="region-picker__option" id="region-option-${index}" role="option" aria-selected="false" data-index="${index}">
        <span class="region-picker__district">${escapeHtml(match.district)}</span>
        <span class="region-picker__province">${escapeHtml(match.province)}</span>
      </li>`).join("");
    list.hidden = false;
    input?.setAttribute("aria-expanded", "true");

    const hidden = result.total - matches.length;
    more.textContent = hidden > 0 ? `${result.total}건 · 이름을 더 입력하면 좁혀집니다` : "";
    more.hidden = hidden <= 0;
    paintActive();
  };

  const choose = (index: number): void => {
    const match = matches[index];
    if (!match) return;
    const input = root.querySelector<HTMLInputElement>(".region-picker__input");
    if (input) input.value = `${match.province} ${match.district}`;
    setRegion(match.province, match.district);
    closeList();
    const more = root.querySelector<HTMLElement>(".region-picker__more");
    if (more) more.hidden = true;
  };

  const setPickerMode = (mode: "search" | "browse"): void => {
    const block = picker();
    const browse = root.querySelector<HTMLElement>(".region-browse");
    if (!block || !browse) return;
    block.hidden = mode !== "search";
    browse.hidden = mode !== "browse";
    if (mode === "search") root.querySelector<HTMLInputElement>(".region-picker__input")?.focus();
    else root.querySelector<HTMLSelectElement>("[data-region-province]")?.focus();
  };

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const tab = target?.closest<HTMLElement>("[data-tab]")?.dataset.tab;
    if (tab === "login" || tab === "signup") {
      showTab(tab);
      return;
    }

    const demo = target?.closest<HTMLElement>("[data-demo-username]");
    if (demo) {
      const form = demo.closest<HTMLFormElement>('[data-form="login"]');
      const username = form?.querySelector<HTMLInputElement>('input[name="username"]');
      const password = form?.querySelector<HTMLInputElement>('input[name="password"]');
      if (username) username.value = demo.dataset.demoUsername ?? "";
      if (password) password.value = demo.dataset.demoPassword ?? "";
      if (form) clearError(form);
      // 채우기만 하고 바로 로그인하지는 않는다. 무엇으로 들어가는지 보고 누르게 둔다.
      form?.querySelector<HTMLElement>(".auth__submit")?.focus();
      return;
    }

    const option = target?.closest<HTMLElement>(".region-picker__option");
    if (option) {
      choose(Number(option.dataset.index));
      return;
    }

    const regionAction = target?.closest<HTMLElement>("[data-region-action]")?.dataset.regionAction;
    if (regionAction === "browse" || regionAction === "search") {
      setRegion("", "");
      setPickerMode(regionAction);
    }
  });

  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    // 고치기 시작하면 오류 문장을 내린다. 이미 손대고 있는 값을 두고 계속 빨간 줄을
    // 띄워 두면 잔소리가 된다. 틀렸으면 제출할 때 다시 뜬다.
    // runSearch보다 먼저 지워야 한다 — 검색 결과가 없으면 아래에서 다시 붙인다.
    const form = target.closest<HTMLFormElement>(".auth__form");
    if (form) clearError(form);

    if (!target.classList.contains("region-picker__input")) return;
    // 직접 고른 값이 아니면 전송값을 비워 둔다. 목록에 없는 문자열이 서버로 가면 400이 된다.
    setRegion("", "");
    runSearch(target.value);
  });

  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("region-picker__input")) return;
    const list = listbox();
    const open = Boolean(list && !list.hidden);

    if (event.key === "Escape") {
      closeList();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!open) {
        runSearch(target.value);
        return;
      }
      event.preventDefault();
      const last = matches.length - 1;
      if (event.key === "ArrowDown") activeIndex = activeIndex >= last ? 0 : activeIndex + 1;
      else activeIndex = activeIndex <= 0 ? last : activeIndex - 1;
      paintActive();
      return;
    }
    if (event.key === "Enter" && open && activeIndex >= 0) {
      // 폼 제출로 새지 않게 막는다. 후보를 고르는 중이다.
      event.preventDefault();
      choose(activeIndex);
    }
  });

  root.addEventListener("change", (event) => {
    const target = event.target as HTMLElement;
    const signupForm = root.querySelector<HTMLFormElement>('[data-form="signup"]');
    if (!signupForm) return;

    if (target.matches('input[name="role"]')) {
      const role = (target as HTMLInputElement).value as UserRole;
      const regionBlock = signupForm.querySelector<HTMLElement>(".auth__region");
      if (regionBlock) regionBlock.hidden = role !== "creator";
      syncSignupSubmit(signupForm);
      return;
    }

    if (target.matches("[data-region-province]")) {
      const province = (target as HTMLSelectElement).value;
      const districtSelect = signupForm.querySelector<HTMLSelectElement>("[data-region-district]");
      if (!districtSelect) return;
      districtSelect.innerHTML = province
        ? `<option value="">선택하세요</option>${districtOptions(regions, province)}`
        : '<option value="">시/도를 먼저 선택하세요</option>';
      districtSelect.disabled = !province;
      setRegion("", "");
      return;
    }

    if (target.matches("[data-region-district]")) {
      const district = (target as HTMLSelectElement).value;
      const province = signupForm.querySelector<HTMLSelectElement>("[data-region-province]")?.value ?? "";
      setRegion(district ? province : "", district);
    }
  });

  root.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    if (!form.matches(".auth__form")) return;
    event.preventDefault();
    clearError(form);

    const formData = new FormData(form);
    const username = String(formData.get("username") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    if (form.dataset.form === "login") {
      const keepSignedIn = formData.get("keepSignedIn") === "on";
      login(username, password)
        .then((user) => {
          setLoginPersistence(keepSignedIn);
          setCurrentUser(user);
          render(root, regions);
          window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
        })
        .catch((error: unknown) => {
          // 서버는 아이디가 없는 건지 비밀번호가 틀린 건지 구분해 주지 않는다(그게 맞다).
          // 다시 칠 곳은 비밀번호 하나뿐이라 그 칸만 짚는다. 아이디 값은 지우지 않는다.
          showError(form, error instanceof Error ? error.message : "로그인에 실패했습니다.", 'input[name="password"]');
        });
      return;
    }

    const name = String(formData.get("name") ?? "").trim();
    const role = String(formData.get("role") ?? "viewer") as UserRole;
    const province = String(formData.get("province") ?? "").trim();
    const district = String(formData.get("district") ?? "").trim();

    if (!name) {
      showError(form, "이름을 입력해주세요.", 'input[name="name"]');
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      showError(form, "아이디는 영어, 숫자, 특수문자로 8~15자여야 합니다.", 'input[name="username"]');
      return;
    }
    if (!PASSWORD_REGEX.test(password)) {
      showError(form, "비밀번호는 영어, 숫자, 특수문자를 각각 1개 이상 포함해 10~64자여야 합니다.", 'input[name="password"]');
      return;
    }
    if (role === "creator" && (!province || !district)) {
      // 서버로 갈 값은 숨은 input에 담기지만 사람이 고치는 곳은 검색칸이라 그쪽을 짚는다.
      // 시·도부터 고르는 방식으로 넘어간 상태면 검색칸이 없어서 문장만 뜬다.
      showError(form, "제작 계정은 지자체(시/도, 시/군/구)를 선택해야 합니다.", ".region-picker__input");
      return;
    }

    signup({
      username,
      name,
      password,
      role,
      ...(role === "creator" ? { province, district } : {}),
    })
      .then((user) => {
        setLoginPersistence(false);
        setCurrentUser(user);
        render(root, regions);
        window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
      })
      .catch((error: unknown) => {
        showError(form, error instanceof Error ? error.message : "회원가입에 실패했습니다.");
      });
  });

  // 로그인·로그아웃은 셸이나 다른 화면에서도 일어난다. 상태가 바뀌면 이 화면도 따라 바뀐다.
  window.addEventListener("promhub:auth-changed", () => render(root, regions));

  fetchRegions()
    .then((fetchedRegions) => {
      regions = fetchedRegions;
      render(root, regions);
    })
    .catch(() => {
      render(root, []);
    });

  render(root, regions);
}
