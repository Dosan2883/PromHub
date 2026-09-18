import type { SocialPlatform } from "./types";

/**
 * 채널 실제 로고 넷 — deck.ts 성과 요약 카드의 채널별 조회수와 성과 화면의 배포한 글
 * 표가 함께 쓴다. 한 곳에 두는 이유: 이건 화면마다 표현이 갈라져도 되는 계산 결과가
 * 아니라 상표(브랜드 로고)다 — 같은 채널이 화면마다 다르게 생기면 그 자체가 결함으로
 * 읽힌다(결정문 25절 "계산은 공유, 표현은 분리"의 예외 자리).
 *
 * ⚠️ 이미지 파일 자체를 못 받는다(붙여넣은 사진은 대화에만 있고 프로젝트로 못
 *    들어온다) — 그래서 모양을 그대로 본떠 벡터로 다시 그렸다.
 */
/**
 * ⚠️ 그라데이션 id 는 호출마다 새로 만든다. 표는 한 화면에 인스타그램 배지가 여러 줄
 *    나올 수 있어, 고정 id 를 쓰면 문서 안에 같은 id 가 여러 번 생긴다(무효한 HTML) —
 *    지금은 정의가 다 같아 우연히 제대로 보이지만, id 충돌 자체는 고쳐야 할 결함이다.
 */
let instagramGradientSeq = 0;

export function platformLogoMarkup(platform: SocialPlatform, size = 20, className = "platform-logo"): string {
  if (platform === "instagram") {
    const gradientId = `platform-logo-instagram-gradient-${instagramGradientSeq++}`;
    return `
          <svg class="${className}" data-platform="instagram" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
            <defs>
              <linearGradient id="${gradientId}" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#FEDA75" />
                <stop offset="25%" stop-color="#FA7E1E" />
                <stop offset="50%" stop-color="#D62976" />
                <stop offset="75%" stop-color="#962FBF" />
                <stop offset="100%" stop-color="#4F5BD5" />
              </linearGradient>
            </defs>
            <rect x="1" y="1" width="22" height="22" rx="6" fill="url(#${gradientId})" />
            <rect x="6.5" y="6.5" width="11" height="11" rx="3.5" fill="none" stroke="#fff" stroke-width="1.6" />
            <circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" stroke-width="1.6" />
            <circle cx="16.6" cy="7.4" r="1" fill="#fff" />
          </svg>`;
  }
  if (platform === "youtube") {
    return `
          <svg class="${className}" data-platform="youtube" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
            <rect x="1" y="4" width="22" height="16" rx="7" fill="#FF0000" />
            <path d="M10 8.2 17 12 10 15.8Z" fill="#fff" />
          </svg>`;
  }
  if (platform === "facebook") {
    return `
          <svg class="${className}" data-platform="facebook" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="#1877F2" />
            <path d="M14.7 8.6H16V6H14.2C11.9 6 10.6 7.3 10.6 9.6V11H8.6V13.5H10.6V19H13.1V13.5H15.3L15.7 11H13.1V9.7C13.1 9 13.4 8.6 14.7 8.6Z" fill="#fff" />
          </svg>`;
  }
  // x
  return `
          <svg class="${className}" data-platform="x" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
            <rect x="1" y="1" width="22" height="22" rx="6" fill="#000" />
            <path d="M12.9 11.3 17.6 6h-1.6l-4 4.6L8.7 6H5l4.9 6.9L5 18h1.6l4.3-4.9 3.5 4.9H18l-5.1-6.7Zm-1.5 1.7-.5-.7L6.9 7h1.5l3.2 4.4.5.7 4.1 5.7h-1.5l-3.3-4.8Z" fill="#fff" />
          </svg>`;
}
