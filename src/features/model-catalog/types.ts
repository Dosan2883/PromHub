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

/**
 * 고를 수 있는 모델 하나. `promhub:model-options` 로 오가는 계약이라 양쪽이 같은 것을 본다.
 * ⚠️ 서버가 설명(`description`)을 주지 않으므로 이름 말고는 담을 것이 없다 — 57절 조사.
 */
export type ModelOption = { id: string; provider: string; model: string };

/** `ready` 는 「목록을 받아 봤는가」다. 아직이면 받는 쪽이 「불러오는 중」을 보인다. */
export type ModelOptions = { copy: ModelOption[]; cardNews: ModelOption[]; ready: boolean };
