import { beginSocialConnection, disconnectSocialAccount } from "./leaderboard-api";
import { PLATFORM_MARKS } from "./leaderboard-metrics";
import type { SocialAccount, SocialPlatform } from "./types";

/**
 * SNS 계정 목록 — **한 벌만 둔다.**
 *
 * ⚠️⚠️ 이것을 쓰는 곳이 **둘**이다.
 *    성과 화면의 `<dialog class="leaderboard-connect">`(leaderboard.ts)
 *    마이페이지의 「SNS 연결」 탭(my-page.ts)
 *    예전에는 성과 쪽 다이얼로그 안에 마크업과 누름 처리가 함께 박혀 있었다. 마이페이지가
 *    같은 목록을 인라인으로 그리게 되면서, 그대로 두면 **연결·해제 처리가 두 벌**이 된다 —
 *    한쪽만 고치면 다른 쪽이 조용히 옛 동작을 한다(40절).
 *
 * ⚠️ 여기는 **목록과 그 누름 처리까지만** 맡는다. 다이얼로그의 여닫이·바깥 클릭·✕ 는
 *    부르는 쪽 것이라 가져오지 않는다.
 */

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function isPlatform(value: string | undefined): value is SocialPlatform {
  return value === "instagram" || value === "youtube" || value === "facebook" || value === "x";
}

/** 목록 위에 서는 안내. 서버에 OAuth 설정이 하나도 없으면 무엇을 해야 하는지부터 말한다. */
export function socialAccountsNotice(accounts: SocialAccount[]): string {
  const configured = accounts.filter((account) => account.configured).length;
  return configured > 0
    ? "연결을 누르면 각 SNS의 공식 로그인·동의 화면으로 이동합니다. 액세스 토큰은 암호화되어 서버에만 저장됩니다."
    : "서버에 SNS OAuth 환경변수를 설정하면 실제 계정을 연결할 수 있습니다. 필요한 값은 프로젝트 README를 확인해 주세요.";
}

/**
 * 계정 줄들.
 * ⚠️ 클래스 이름은 `leaderboard-connect__*` 를 그대로 쓴다. 이름을 바꾸면 스타일이 두 벌이 된다 —
 *    쓰는 곳이 늘었다고 해서 생긴 것이 달라진 것은 아니다.
 */
export function socialAccountsMarkup(accounts: SocialAccount[]): string {
  return `<div class="leaderboard-connect__list">${accounts.map((account) => `
          <article class="leaderboard-connect__account" data-connected="${account.connected}" data-configured="${account.configured}">
            <span class="leaderboard-platform__mark" data-platform="${escapeHtml(account.platform)}" aria-hidden="true">${escapeHtml(PLATFORM_MARKS[account.platform])}</span>
            <span class="leaderboard-connect__identity">
              <strong>${escapeHtml(account.name)}</strong>
              <span>${account.connected
    ? escapeHtml(account.handle)
    : escapeHtml(account.statusMessage ?? (account.configured ? "연결된 계정 없음" : "서버 설정 필요"))}</span>
            </span>
            <button type="button" data-account-platform="${escapeHtml(account.platform)}" data-account-action="${account.connected ? "disconnect" : "connect"}"${account.configured ? "" : " disabled"}>${account.connected ? "연결 해제" : account.configured ? "연결" : "설정 필요"}</button>
          </article>`).join("")}
        </div>`;
}

/**
 * 연결·해제 누름 처리를 `root` 에 건다.
 *
 * ⚠️ 연결은 **이 페이지를 떠난다** — SNS 의 동의 화면으로 이동한다. 떠나기 전에
 *    `promhub:social-oauth-starting` 을 알려 `auth.ts` 가 세션을 붙잡아 두게 한다.
 *    돌아오는 자리는 마이페이지의 「SNS 연결」 탭으로 못 박혀 있다(main.ts).
 * ⚠️ 해제는 떠나지 않으므로 `onChanged` 로 부르는 쪽이 다시 그리게 한다.
 * ⚠️ 주소는 https 만 받는다. 서버가 준 값이라도 그대로 이동하지 않는다.
 */
export function bindSocialAccountActions(root: HTMLElement, onChanged: () => void): void {
  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const button = target?.closest<HTMLButtonElement>("[data-account-platform]");
    const platform = button?.dataset.accountPlatform;
    if (!button || !isPlatform(platform)) return;
    const action = button.dataset.accountAction;
    if (action !== "connect" && action !== "disconnect") return;
    button.disabled = true;
    void (async () => {
      try {
        if (action === "disconnect") {
          await disconnectSocialAccount(platform);
          window.dispatchEvent(new CustomEvent("promhub:social-accounts-changed"));
          onChanged();
          return;
        }
        const authorizationUrl = new URL(await beginSocialConnection(platform));
        if (authorizationUrl.protocol !== "https:") throw new Error("SNS 인증 주소가 안전하지 않습니다.");
        /**
         * ⚠️ `auth.ts` 가 이 신호로 세션을 붙잡아 둔다(markSocialOAuthReturnPending).
         *    떠났다 돌아오는 사이에 로그아웃되면 안 되기 때문이다.
         * ⚠️ 예전에는 「돌아갈 화면」을 실어 보냈는데 **읽는 곳이 없어졌다** —
         *    돌아오면 어디서 시작했든 마이페이지의 「SNS 연결」 탭으로 간다(main.ts).
         */
        window.dispatchEvent(new CustomEvent("promhub:social-oauth-starting"));
        window.location.assign(authorizationUrl.href);
      } catch (error) {
        window.dispatchEvent(new CustomEvent("promhub:notice", {
          detail: { message: error instanceof Error ? error.message : "SNS 연결을 처리하지 못했습니다." },
        }));
        if (button.isConnected) button.disabled = false;
      }
    })();
  });
}
