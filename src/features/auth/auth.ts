import type { Region, UserRole } from "./types";
import { fetchRegions, login, logoutOnPageExit, signup } from "./auth-api";
import { brandMark } from "../brand/brand-mark";
import { INTRO_LEAD, INTRO_TITLE_LINES, SUMMARY } from "../landing/landing";
import { startPhotoSlides } from "../landing/photo-slides";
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

/**
 * 맞는 후보는 **전부 보여 준다.** 목록 자체가 스크롤되므로(styles.css 의 max-height + overflow)
 * 잘라 낼 이유가 없다.
 *
 * ⚠️ 예전에는 여섯 개로 잘라 두고 「이름을 더 입력하면 좁혀집니다」라고 안내했다. 그런데
 * 찾는 것이 일곱 번째에 있으면 그것이 있는 줄도 모르고, 무엇을 더 쳐야 할지도 알 수 없다.
 * 「구」로 75건이 걸리는 것이 그 경우다.
 */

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
  return { matches: found, total: found.length };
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
          <p class="auth-signed__role">홍보물 제작 계정</p>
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
 * 심사·시연용 체험 계정. 홍보물 만들기는 로그인해야 들어갈 수 있어,
 * 가입을 거쳐야 핵심 기능을 볼 수 있으면 첫 관문에서 막힌다.
 * 구경만 하는 「일반 계정」도 있었지만, 로그인 없이 피드를 볼 수 있어 쓸 일이 없어 없앴다.
 */
const DEMO_ACCOUNTS: Array<{ username: string; password: string; label: string; note: string }> = [
  {
    username: "hongbo1234",
    password: "hongbo0012@",
    label: "홍보물 제작 계정",
    note: "홍보물을 만들 수 있는 계정입니다. 전북특별자치도 전주시 소속입니다.",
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
              aria-label="${escapeHtml(account.label)} 자격을 입력칸에 채우기">
              <span class="demo-account__label">${escapeHtml(account.label)}</span>
              <span class="demo-account__credential">${escapeHtml(account.username)} / ${escapeHtml(account.password)}</span>
              <span class="demo-account__note">${escapeHtml(account.note)}</span>
            </button>`).join("")}
            <p class="demo-accounts__hint">누르면 입력칸에 채워집니다.</p>
          </div>`;
}

/**
 * 비밀번호 칸 위에 겹쳐 놓는 「보기」 단추.
 * ⚠️ label 밖에 둔다 — label 안의 button 은 라벨이 가리키는 칸이 무엇인지 흐린다.
 *    대신 감싼 .auth__password 가 단추 자리를 잡아준다.
 */
function passwordToggle(): string {
  return `<button
              class="auth__password-toggle"
              type="button"
              data-password-toggle
              aria-pressed="false"
              aria-label="비밀번호 보기">보기</button>`;
}

/**
 * 지금 돌고 있는 사진 슬라이드의 정리. ⚠️ **`render()` 가 DOM 을 갈기 전에 부른다**(87절).
 *
 * ⚠️⚠️ `render()` 는 **다섯 자리에서 불린다**(부팅 때만 두 번 — `:709` 동기 · `:703` 지역 도착).
 *    `startPhotoSlides` 는 **한 번 부르는 것을 전제로** 만들어졌고 안의 가드가 클로저라
 *    **호출끼리는 안 막는다.** 안 거두면 관광 사진 요청이 render 마다 늘고 리스너가 쌓인다.
 */
let stopSlides: (() => void) | undefined;

function render(root: HTMLElement, regions: Region[]): void {
  // ⚠️ 갈아 끼우기 **전에** 거둔다. 뒤에 거두면 이미 떨어져 나간 것을 붙잡는다.
  stopSlides?.();
  stopSlides = undefined;
  const user = getCurrentUser();
  if (user) {
    root.innerHTML = signedInPanel(user);
    return;
  }
  root.innerHTML = `
    <section class="auth" aria-labelledby="auth-title">
      <!--
        왼쪽 패널 — **랜딩과 같은 그림**이다(87절). 어두운 사진 슬라이드 위에 브랜드·제목·본문·사실 셋.
        ⚠️ 랜딩에서 바로 오는 화면이라 여기서 세계가 바뀌면 이음매가 눈에 걸린다.

        ⚠️⚠️ 클래스가 landing__ 인 것들은 **랜딩과 CSS 를 함께 쓴다.** 도형이 같은데 CSS 를
           두 벌로 두면 갈라진다(40절). photo-slides.ts 의 prefix 옵션이 그러라고 있는 것이다.
           ⚠️ **그래서 .landing__* 은 이제 「랜딩 전용」이 아니다** — 이름이 거짓말을 시작하는
              자리다. 이름을 바꿀지는 미결로 뒀다(87절).

        ⚠️ 브랜드는 **누르면 랜딩으로 간다.** 상단바를 이 화면에서 감추므로(시안대로)
           나갈 길이 여기뿐이다.
      -->
      <aside class="auth__aside">
        <div class="landing__photos" aria-hidden="true"></div>
        <div class="landing__scrim" aria-hidden="true"></div>
        <div class="landing__vignette" aria-hidden="true"></div>
        <div class="landing__tint" aria-hidden="true"></div>
        <div class="auth__aside-inner">
          <button class="auth__aside-brand" type="button" data-screen="landing" aria-label="PromHub 소개로">
            ${brandMark("landing__mark")}
            <span class="landing__wordmark">Prom<span class="landing__wordmark-hub">Hub</span></span>
          </button>
          <h2 class="auth__aside-title">${INTRO_TITLE_LINES.join("<br>")}</h2>
          <p class="auth__aside-lead">${escapeHtml(INTRO_LEAD)}</p>
          <ul class="auth__aside-facts">${SUMMARY.map((item) => `
            <li>${escapeHtml(item)}</li>`).join("")}
          </ul>
        </div>
        <!-- 캡션·표시기 — photo-slides 가 채우고 hidden 을 푼다. ⚠️ 좁은 폭에서는 통째로 감춘다. -->
        <div class="landing__foot" hidden>
          <span class="landing__caption"></span>
          <div class="landing__dots" role="presentation"></div>
        </div>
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
          <div class="auth__password">
            <label class="auth__field">
              <span>비밀번호</span>
              <input type="password" name="password" autocomplete="current-password" required />
            </label>
            ${passwordToggle()}
          </div>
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
          <div class="auth__password">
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
            ${passwordToggle()}
          </div>
          <!-- 계정은 제작 계정 하나뿐이라 고르는 칸이 없다. 지자체는 처음부터 보인다. -->
          <div class="auth__region">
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
                <!--
                  후보 목록은 입력칸 안에 두고 폼 위에 겹쳐 띄운다.
                  흐름에 두면 목록이 열릴 때마다 아래 칸과 회원가입 단추가 밀려 내려가고,
                  왼쪽 안내까지 그 절반만큼 따라 움직인다.
                -->
                <div class="region-picker__popover">
                  <!-- 건수를 목록 위에 둔다. 아래에 두면 목록을 끝까지 내려야 보이고, 읽는 사람에게도 몇 건인지 먼저 알리는 편이 낫다. -->
                  <p class="region-picker__more" hidden></p>
                  <ul class="region-picker__list" id="region-listbox" role="listbox" aria-label="지자체 후보" hidden></ul>
                  <div class="region-picker__empty" hidden>
                    <p class="region-picker__error" role="alert"></p>
                    <p class="region-picker__tip">시/군/구 이름만 입력해 보세요. 읍·면 단위는 찾을 수 없습니다.</p>
                    <button class="region-picker__fallback" type="button" data-region-action="browse">시·도부터 고르기</button>
                  </div>
                </div>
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
          <button class="auth__submit" type="submit">회원가입</button>
        </form>
      </div>
    </section>`;

  // ⚠️ innerHTML **뒤**라야 `.landing__photos` 자리가 있다. 앞에서 부르면 조용히 아무것도 안 한다.
  //    ⚠️ region 을 안 넘긴다 — 랜딩과 같이 전국에서 뽑는다(72절).
  //    ⚠️ refresh 를 안 켠다 — 랜딩과 같은 이유다. 잠깐 있다 떠나는 화면이라 갈아 끼울 일이 없다(78절).
  stopSlides = startPhotoSlides(root, { prefix: "landing", screen: "login" });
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

    // ⚠️ 목록이 스크롤되므로 짚은 항목을 따라가야 한다. 안 그러면 ↓ 를 눌러 내려간 항목이
    // 화면 밖에 있어, 무엇이 짚혔는지 안 보인 채로 Enter 를 누르게 된다.
    // nearest 라야 이미 보이는 항목에서 화면이 덜컥거리지 않는다.
    if (activeIndex >= 0) options[activeIndex]?.scrollIntoView({ block: "nearest" });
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

    // 이제 감추는 것이 없다. 몇 건인지만 알린다 — 많으면 스크롤해야 한다는 신호가 된다.
    more.textContent = `${result.total}건`;
    more.hidden = result.total <= 1;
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
    const passwordToggleButton = target?.closest<HTMLElement>("[data-password-toggle]");
    if (passwordToggleButton) {
      const input = passwordToggleButton
        .closest(".auth__password")
        ?.querySelector<HTMLInputElement>('input[name="password"]');
      if (input) {
        const showing = input.type === "text";
        input.type = showing ? "password" : "text";
        passwordToggleButton.textContent = showing ? "보기" : "숨기기";
        passwordToggleButton.setAttribute("aria-pressed", showing ? "false" : "true");
        passwordToggleButton.setAttribute("aria-label", showing ? "비밀번호 보기" : "비밀번호 숨기기");
        // 치던 자리를 잃지 않게 커서를 끝으로 되돌린다. type 을 바꾸면 커서가 앞으로 튄다.
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
      return;
    }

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
      return;
    }

    // ⚠️⚠️ 화면 이동 — **다른 여덟 곳이 다 하는 것을 이 화면만 안 하고 있었다**
    //    (`home.ts` · `landing.ts` · `deck.ts` · `gallery.ts` · `leaderboard.ts` · `my-page.ts` ·
    //     `settings.ts` · `rail.ts`). 그래서 signedInPanel 의 **「홈으로」가 눌러도 아무 일이
    //    없었다** — 실측으로 확인했다(눌러도 `data-screen` 이 `login` 그대로). 51절과 같은 자리다.
    //    ⚠️ 왼쪽 브랜드를 넣으면서 필요해졌고, 넣으니 그 죽은 버튼도 함께 살아난다. 87절.
    // ⚠️ `button` 으로 한정한다 — 안 그러면 `closest` 가 `<html>` 의 data-screen 까지 올라간다(30절).
    const screen = target?.closest<HTMLElement>("button[data-screen]")?.dataset.screen;
    if (screen) window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen } }));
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
    // 계정 종류를 고르는 칸이 없다. 서버도 제작 계정만 받는다.
    const role: UserRole = "creator";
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
    if (!province || !district) {
      // 서버로 갈 값은 숨은 input에 담기지만 사람이 고치는 곳은 검색칸이라 그쪽을 짚는다.
      // 시·도부터 고르는 방식으로 넘어간 상태면 검색칸이 없어서 문장만 뜬다.
      showError(form, "소속 지자체(시/도, 시/군/구)를 선택해야 합니다.", ".region-picker__input");
      return;
    }

    signup({
      username,
      name,
      password,
      role,
      province,
      district,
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

  // 랜딩의 「회원가입」이 가입 탭에 바로 착지하게 한다 — 밖에서 탭을 여는 유일한 길이다(71절).
  window.addEventListener("promhub:auth-tab", (event) => {
    const { tab } = (event as CustomEvent<{ tab?: unknown }>).detail ?? {};
    if (tab === "login" || tab === "signup") showTab(tab);
  });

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
