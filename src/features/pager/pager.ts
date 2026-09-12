/**
 * 쪽 넘김 — **관광 데이터(사진첩)와 성과(배포한 글)가 함께 쓴다.**
 *
 * ⚠️ 원래 `gallery.ts` 안에만 있었고 클래스도 `gallery-pager__*` 였다. 성과 화면에도
 *    같은 것이 필요해지면서 여기로 모았다 — 40절 「막는 길은 가져다 쓰는 것(import)뿐」.
 *    ⚠️ 옮겨 적었으면 **같은 줄이 두 벌**이 되어, 한쪽만 고쳐도 아무도 모른다.
 *       « » 가 건너뛰는 쪽 수처럼 눈에 잘 안 띄는 값이 특히 그렇다.
 *
 * ⚠️ 이름을 `pager__*` 로 바꿨다. 사진첩 전용이 아니게 되었는데 이름만 그대로 두면
 *    성과 화면 마크업에 `gallery-` 가 박힌다.
 */

/** 쪽 번호 단추를 한 번에 몇 개 보일지. « » 는 정확히 이만큼 건너뛴다. */
export const PAGE_WINDOW = 10;

/** 지금 쪽이 속한 묶음의 첫 쪽. 1~10 을 보고 있으면 1, 11~20 이면 11. */
export function pageWindowStart(page: number): number {
  return Math.floor((page - 1) / PAGE_WINDOW) * PAGE_WINDOW + 1;
}

/**
 * 한 쪽만 있으면 빈 문자열을 준다 — 넘길 곳이 없는데 단추만 놓이면 눌러도 아무 일이 없다.
 *
 * ⚠️ `data-page` · `data-page-jump` · `data-page-input` 세 표시로 동작을 건다.
 *    쓰는 쪽이 **자기 뿌리에** 리스너를 달아야 한다 — 두 화면이 같은 표시를 쓰므로
 *    document 에 달면 서로의 것을 주워 먹는다.
 */
export function pagerMarkup(page: number, totalPages: number): string {
  if (totalPages <= 1) return "";
  const start = pageWindowStart(page);
  const end = Math.min(start + PAGE_WINDOW - 1, totalPages);
  const numbers = Array.from({ length: end - start + 1 }, (_, index) => start + index)
    .map((number) => `
      <button class="pager__page" type="button" data-page="${number}"
        data-active="${number === page}"${number === page ? ' aria-current="page"' : ""}>${number}</button>`)
    .join("");
  return `
      <button class="pager__jump" type="button" data-page-jump="back"
        aria-label="앞 ${PAGE_WINDOW}쪽"${start <= 1 ? " disabled" : ""}>«</button>${numbers}
      <button class="pager__jump" type="button" data-page-jump="forward"
        aria-label="다음 ${PAGE_WINDOW}쪽"${end >= totalPages ? " disabled" : ""}>»</button>
      <label class="pager__jump-to">
        <input class="pager__input" type="text" inputmode="numeric" data-page-input
          value="${page}" aria-label="쪽 번호 (전체 ${totalPages}쪽)" />
        <span class="pager__total">/ ${totalPages}</span>
      </label>`;
}

/**
 * 입력칸에 친 쪽 번호를 실제 있는 쪽으로 당긴다.
 *
 * ⚠️ 범위 밖이면 **버리지 않고 끝 쪽으로 당긴다.** 없는 쪽을 부르면 빈 화면이 돌아오고,
 *    아무 일도 안 하면 사람은 자기가 잘못 쳤는지 화면이 멈췄는지 알 수 없다.
 * ⚠️ 숫자가 아닌 글자는 떼고 본다 — 「12쪽」처럼 쳐도 12 로 간다.
 */
export function clampPageInput(value: string, totalPages: number): number {
  const asked = Number(value.replace(/[^0-9]/g, ""));
  return Math.min(Math.max(1, asked || 1), totalPages);
}
