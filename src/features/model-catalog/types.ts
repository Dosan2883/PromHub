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

export type ModelOptions = {
  copy: ModelOption[];
  cardNews: ModelOption[];
  /** 「목록을 받아 봤는가」다. 아직이면 받는 쪽이 「불러오는 중」을 보인다. */
  ready: boolean;
  /**
   * 그 칸에 실린 목록이 **내 API 키로 받은 것인가**. 서버 기본 목록이면 false.
   *
   * ⚠️ 「키가 저장돼 있는가」가 **아니다.** 마운트 직후에는 저장된 키가 있어도 조회가
   * 아직 안 끝나 서버 목록이 실리는데, 그때 true 를 보내면 받는 쪽이 없는 사실을 그린다.
   * **실린 목록 자체의 성질**로 잡아야 어느 순간에 봐도 참이다.
   *
   * ⚠️ 슬롯마다 따로다 — 문구에만 키를 넣은 상태가 있다(저장 키가 `promhub:copyApiKey:auto`
   * 와 `promhub:cardNewsApiKey:auto` 로 갈려 있다).
   */
  keyed: { copy: boolean; cardNews: boolean };
};
