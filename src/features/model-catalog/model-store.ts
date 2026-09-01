/**
 * 고른 모델의 저장과 무효화. 결정문 52절 (4) 의 네 규칙이 여기 한 곳에만 있다.
 *
 * ⚠️ 왜 공용 모듈인가 — 스튜디오만 고르던 것을 작업 홈에서도 고르게 되면
 * 이 네 규칙이 두 벌이 된다. 한쪽만 고치면 갈리고, 갈린 상태가 겉으로 안 드러난다
 * (`safeMediaUrl` 5벌이 이미 그 상태로 미결에 있다).
 *
 * ⚠️ 여기에 담지 않는 것 — 목록 가져오기(전송) · 위치 계산 · 마크업.
 * 25절 「계산은 공유, 표현은 분리」다. `<select>` 를 아는 코드는 화면 쪽에 남는다.
 */
import type { ModelSlot, StoredModel } from "./types";

/** ⚠️ 이 키를 읽는 곳이 하나 더 있다 — `deck.ts` 가 부제·알약을 그릴 때 읽는다. */
function modelStorageKey(slot: ModelSlot): string {
  return `promhub:model:${slot}`;
}

/** 규칙 ④ — 깨졌거나 localStorage 가 막혔으면 **없는 것으로 본다.** 예외를 밖으로 내지 않는다. */
export function loadStoredModel(slot: ModelSlot): StoredModel | undefined {
  try {
    const raw = window.localStorage.getItem(modelStorageKey(slot));
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return undefined;
    const value = parsed as Record<string, unknown>;
    const scope = value.scope === "key" ? "key" : value.scope === "server" ? "server" : undefined;
    if (!scope || typeof value.provider !== "string" || typeof value.model !== "string") return undefined;
    return { scope, provider: value.provider, model: value.model };
  } catch {
    // 저장된 값이 깨졌거나 localStorage 가 막혔다. 없는 것으로 본다.
    return undefined;
  }
}

/**
 * 저장하거나(값이 있으면) 지운다(없으면). 끝에 `promhub:model-changed` 를 쏜다.
 *
 * ⚠️ `storage` 이벤트는 **다른 탭에서만** 뜨므로 같은 탭의 작업 홈이 못 듣는다.
 * 그래서 직접 만든 이벤트를 쓴다 — 52절 (4).
 */
export function storeModel(slot: ModelSlot, value: StoredModel | undefined): void {
  try {
    if (value) window.localStorage.setItem(modelStorageKey(slot), JSON.stringify(value));
    else window.localStorage.removeItem(modelStorageKey(slot));
  } catch {
    // 브라우저가 localStorage를 막아둔 경우 조용히 무시한다.
  }
  window.dispatchEvent(new CustomEvent("promhub:model-changed", { detail: { slot } }));
}

/**
 * 저장값을 지금 목록에 비추어 판정한다. **못 쓰는 값이면 그 자리에서 버린다.**
 *
 * 규칙 ③ — 서버 목록과 개인 키 목록은 다른 집합이라 `scope` 가 다르면 적용하지 않는다.
 *          ⚠️ 이때는 **버리지 않는다** — 키를 다시 넣으면 되살아나야 한다.
 * 규칙 ① — 목록에 없으면 버린다. 목록은 서버가 줄 때마다 달라진다.
 *
 * ⚠️ `availableModels` 를 받는 이유는 `<select>` 를 모르기 위해서다. 옵션에서
 * 값을 꺼내 넘기는 일은 부르는 쪽이 한다 — 25절.
 */
export function pickStoredModel(
  slot: ModelSlot,
  scope: StoredModel["scope"],
  availableModels: readonly string[],
): StoredModel | undefined {
  const saved = loadStoredModel(slot);
  if (!saved || saved.scope !== scope) return undefined;
  if (!availableModels.includes(saved.model)) {
    storeModel(slot, undefined);
    return undefined;
  }
  return saved;
}

/**
 * 규칙 ② — API 키를 지우면 그 키로 받은 목록을 더는 못 부르므로 `scope: "key"` 저장값을 버린다.
 * 키가 없으면 작업 홈 부제가 못 쓰는 모델을 가리키게 된다.
 */
export function dropKeyScopedModel(slot: ModelSlot): void {
  if (loadStoredModel(slot)?.scope === "key") storeModel(slot, undefined);
}
