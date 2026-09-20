/** 모델을 고를 수 있는 자리. 숏폼은 고를 것이 하나뿐이라 슬롯이 없다. */
export type ModelSlot = "copy" | "cardNews";

/**
 * 어느 목록에서 고른 것인지까지 적는다.
 *   server — 키가 없을 때 서버 기본 목록에서 고른 것. **모델 확인 절차가 없다**
 *   key    — 내 API 키로 확인해 받은 목록에서 고른 것
 * 키를 지우면 `key` 쪽은 **쓸 수 없다**. 그때 지운다 — 안 그러면 작업 홈 부제가
 * 못 쓰는 모델을 가리킨다.
 */
export type StoredModel = { scope: "server" | "key"; provider: string; model: string };
