/**
 * 영상을 만들지 말지, 뭐라고 알릴지 정한다.
 *
 * 화면 코드에서 떼어 둔다 — 사진을 못 불러왔을 때만 열리는 갈래라 눈으로 밟아보기가 어렵다.
 * 브라우저 것이 섞이지 않은 순수한 계산이라야 검사가 소스를 그대로 불러와 확인할 수 있다.
 */
export type VideoReadiness =
  | { make: false; message: string }
  | { make: true; note: string };

/**
 * @param wanted 영상에 넣으려고 고른 장수
 * @param drawn  그중 실제로 자르고 출처를 새기는 데 성공한 장수
 */
export function videoReadiness(wanted: number, drawn: number): VideoReadiness {
  // 하나도 못 그렸으면 만들지 않는다. 그대로 두면 자르지도 출처를 새기지도 않은 원본이 쓰이는데,
  // 공공누리 제1유형은 출처 표시가 조건이라 표기 없는 영상은 만들어 두는 것 자체가 문제다.
  if (wanted > 0 && drawn === 0) {
    return { make: false, message: "사진에 출처를 표기하지 못해 영상을 만들지 않았습니다. 잠시 후 다시 시도해 주세요." };
  }
  // 일부만 못 그린 경우는 들어간 사진마다 출처가 새겨져 있어 그대로 만든다.
  // 다만 고른 것과 장수도 길이도 달라지므로 반드시 알린다.
  if (wanted === 0 || drawn === wanted) return { make: true, note: "" };
  return {
    make: true,
    note: ` 고른 ${wanted}장 중 ${wanted - drawn}장을 불러오지 못해 ${drawn}장으로 만들었습니다.`,
  };
}
