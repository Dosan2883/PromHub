import assert from "node:assert/strict";
import { matchingPlace, placeKeyword } from "../../server/features/tourism-data/tourism-place-match.ts";

const candidates = [
  { contentid: "wrong", contenttypeid: "12", title: "저지곶자왈", addr1: "제주특별자치도 서귀포시" },
  { contentid: "right", contenttypeid: "12", title: "저지곶자왈", addr1: "제주특별자치도 제주시 한경면 저지리" },
];

assert.equal(placeKeyword("저지곶자왈 (1)"), "저지곶자왈");
assert.equal(
  matchingPlace(candidates, "저지곶자왈 (1)", "제주특별자치도 제주시 한경면")?.contentid,
  "right",
);
assert.equal(
  matchingPlace(candidates, "다른 관광지", "제주특별자치도 제주시 한경면"),
  undefined,
);

console.log("관광사진 제목·촬영지 매칭 통과");
