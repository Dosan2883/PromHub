import type { Region, UserRole } from "./types";
import { fetchRegions, login, signup } from "./auth-api";
import { setCurrentUser } from "./auth-state";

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

function render(root: HTMLElement, regions: Region[]): void {
  root.innerHTML = `
    <section class="auth" aria-labelledby="auth-title">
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
          <p class="auth__error" role="alert" hidden></p>
          <button class="auth__submit" type="submit">로그인</button>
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
          <fieldset class="auth__role">
            <legend>계정 유형</legend>
            <label><input type="radio" name="role" value="viewer" checked /> 일반 계정 (조회)</label>
            <label><input type="radio" name="role" value="creator" /> 홍보물 제작 계정 (지자체 소속)</label>
          </fieldset>
          <div class="auth__region" hidden>
            <label class="auth__field">
              <span>시/도</span>
              <select name="province">
                <option value="">선택하세요</option>
                ${regions.map((region) => `<option value="${escapeHtml(region.province)}">${escapeHtml(region.province)}</option>`).join("")}
              </select>
            </label>
            <label class="auth__field">
              <span>시/군/구</span>
              <select name="district" disabled>
                <option value="">시/도를 먼저 선택하세요</option>
              </select>
            </label>
          </div>
          <p class="auth__error" role="alert" hidden></p>
          <button class="auth__submit" type="submit">회원가입</button>
        </form>
      </div>
    </section>`;
}

export function mountAuth(root: HTMLElement): void {
  let regions: Region[] = [];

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

  const showError = (form: HTMLFormElement, message: string): void => {
    const errorElement = form.querySelector<HTMLElement>(".auth__error");
    if (!errorElement) return;
    errorElement.textContent = message;
    errorElement.hidden = false;
  };

  const clearError = (form: HTMLFormElement): void => {
    const errorElement = form.querySelector<HTMLElement>(".auth__error");
    if (errorElement) errorElement.hidden = true;
  };

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const tab = target?.closest<HTMLElement>("[data-tab]")?.dataset.tab;
    if (tab === "login" || tab === "signup") showTab(tab);
  });

  root.addEventListener("change", (event) => {
    const target = event.target as HTMLElement;
    const signupForm = root.querySelector<HTMLFormElement>('[data-form="signup"]');
    if (!signupForm) return;

    if (target.matches('input[name="role"]')) {
      const role = (target as HTMLInputElement).value as UserRole;
      const regionBlock = signupForm.querySelector<HTMLElement>(".auth__region");
      if (regionBlock) regionBlock.hidden = role !== "creator";
      return;
    }

    if (target.matches('select[name="province"]')) {
      const province = (target as HTMLSelectElement).value;
      const districtSelect = signupForm.querySelector<HTMLSelectElement>('select[name="district"]');
      if (!districtSelect) return;
      districtSelect.innerHTML = province
        ? `<option value="">선택하세요</option>${districtOptions(regions, province)}`
        : '<option value="">시/도를 먼저 선택하세요</option>';
      districtSelect.disabled = !province;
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
      login(username, password)
        .then((user) => {
          setCurrentUser(user);
          render(root, regions);
          window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
        })
        .catch((error: unknown) => {
          showError(form, error instanceof Error ? error.message : "로그인에 실패했습니다.");
        });
      return;
    }

    const name = String(formData.get("name") ?? "").trim();
    const role = String(formData.get("role") ?? "viewer") as UserRole;
    const province = String(formData.get("province") ?? "").trim();
    const district = String(formData.get("district") ?? "").trim();

    if (!name) {
      showError(form, "이름을 입력해주세요.");
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      showError(form, "아이디는 영어, 숫자, 특수문자로 8~15자여야 합니다.");
      return;
    }
    if (!PASSWORD_REGEX.test(password)) {
      showError(form, "비밀번호는 영어, 숫자, 특수문자를 각각 1개 이상 포함해 10~64자여야 합니다.");
      return;
    }
    if (role === "creator" && (!province || !district)) {
      showError(form, "제작 계정은 지자체(시/도, 시/군/구)를 선택해야 합니다.");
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
        setCurrentUser(user);
        render(root, regions);
        window.dispatchEvent(new CustomEvent("promhub:navigate", { detail: { screen: "home" } }));
      })
      .catch((error: unknown) => {
        showError(form, error instanceof Error ? error.message : "회원가입에 실패했습니다.");
      });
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
