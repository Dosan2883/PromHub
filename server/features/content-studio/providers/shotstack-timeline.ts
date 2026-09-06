/**
 * 숏폼 타임라인 계산. 렌더 요청과 떼어 둔다 —
 * 이 값이 틀리면 사진 사이에 빈 화면이 생기거나 앞 장이 잘리는데,
 * Shotstack 을 부르지 않고는 확인할 수 없으면 그걸 알아챌 방법이 없다.
 */

/**
 * 사진 한 장이 화면에 머무는 시간. 관광지 사진은 어디인지 알아보는 데만도 시간이 걸려,
 * 짧게 넘기면 무엇을 봤는지 남지 않는다.
 *
 * ⚠️ 화면도 같은 값을 따로 갖고 있다(content-studio.ts 의 VIDEO_SECONDS_PER_CUT).
 *    한쪽만 바꾸면 「몇 초짜리가 됩니다」라는 안내가 실제 영상과 어긋난다 — verify-short-form 이 지킨다.
 */
export const SECONDS_PER_IMAGE = 5;

/** 사진이 적을 때도 영상이 너무 짧아지지 않게 두는 바닥. 지금 값이면 세 장까지 여기에 걸린다. */
export const MINIMUM_SECONDS = 15;

/**
 * 영상 한 편에 넣을 수 있는 사진 수.
 * 라우트와 화면과 대본 길이 계산이 모두 이 값을 봐야 해서 계산 쪽에 둔다 —
 * 세 곳에 따로 적어 두면 한 곳만 바뀌었을 때 아무도 모른다.
 */
export const MAX_IMAGES = 5;

/** 사진 장수로 영상이 몇 초가 되는지. 대본 길이를 여기에 맞춘다. */
export function videoSeconds(count: number): number {
  return Math.max(MINIMUM_SECONDS, SECONDS_PER_IMAGE * Math.min(count, MAX_IMAGES));
}

/**
 * 사진마다 언제부터 얼마나 보일지 정한다.
 * 나눗셈이 딱 떨어지지 않아도 마지막 장이 끝까지 채우게 해, 사진 없는 틈이 남지 않는다.
 */
export function imageSlots(count: number): { start: number; length: number }[] {
  const total = Math.max(MINIMUM_SECONDS, SECONDS_PER_IMAGE * count);
  const each = total / count;
  return Array.from({ length: count }, (_, index) => {
    const start = Number((index * each).toFixed(3));
    const end = index === count - 1 ? total : Number(((index + 1) * each).toFixed(3));
    return { start, length: Number((end - start).toFixed(3)) };
  });
}
