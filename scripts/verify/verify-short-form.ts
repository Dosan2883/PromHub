import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_IMAGES, MINIMUM_SECONDS, SECONDS_PER_IMAGE, imageSlots, videoSeconds } from "../../server/features/content-studio/providers/shotstack-timeline.ts";
import { videoReadiness } from "../../src/features/content-studio/video-readiness.ts";

/**
 * 사진 여러 장이 빈틈없이 이어지는지 본다.
 * 틈이 생기면 그 사이에 배경색만 보이고, 겹치면 앞 사진이 잘려 나간다.
 */
for (let count = 1; count <= 5; count += 1) {
  const slots = imageSlots(count);
  assert.equal(slots.length, count);
  assert.equal(slots[0].start, 0, `${count}장: 첫 장이 0초에서 시작해야 한다`);
  for (let index = 1; index < slots.length; index += 1) {
    assert.equal(
      slots[index].start,
      slots[index - 1].start + slots[index - 1].length,
      `${count}장: ${index + 1}번째 사진이 앞 장과 맞닿아야 한다`,
    );
  }
  const total = slots[slots.length - 1].start + slots[slots.length - 1].length;
  assert.equal(total, Math.max(MINIMUM_SECONDS, SECONDS_PER_IMAGE * count), `${count}장: 총 길이`);
}

/**
 * 화면은 「몇 초짜리가 됩니다」를 미리 알려주는데, 그 계산을 서버와 따로 갖고 있다.
 * 한쪽만 바뀌면 안내와 실제 영상이 어긋나므로 같은 값인지 확인한다.
 * 화면 파일은 브라우저 것이라 불러올 수 없어 글자로 읽는다.
 */
const studio = readFileSync(new URL("../../src/features/content-studio/content-studio.ts", import.meta.url), "utf8");
const numberOf = (source: string, name: string): number => {
  const found = source.match(new RegExp(`${name} = ([0-9]+);`));
  assert.ok(found, `${name} 를 찾지 못했다`);
  return Number(found[1]);
};

assert.equal(numberOf(studio, "VIDEO_SECONDS_PER_CUT"), SECONDS_PER_IMAGE, "장당 시간이 화면과 서버가 다르다");
assert.equal(numberOf(studio, "VIDEO_MINIMUM_SECONDS"), MINIMUM_SECONDS, "최소 길이가 화면과 서버가 다르다");
assert.equal(
  numberOf(studio, "MAX_VIDEO_CUTS"),
  MAX_IMAGES,
  "넣을 수 있는 장수가 화면과 서버가 다르다 — 화면에서 고른 것이 서버에서 튕긴다",
);

/**
 * 대본 길이는 영상 길이를 따라가야 한다.
 * 사진이 늘어 영상이 길어졌는데 대본이 그대로면 뒤쪽이 말없이 흘러간다.
 */
for (let count = 1; count <= 7; count += 1) {
  const slots = imageSlots(Math.min(count, MAX_IMAGES));
  const rendered = slots[slots.length - 1].start + slots[slots.length - 1].length;
  assert.equal(videoSeconds(count), rendered, `${count}장: 대본이 잡는 길이와 실제 영상 길이가 다르다`);
}

/**
 * 사진을 못 불러왔을 때. 정상 경로만 눌러봐서는 열리지 않는 갈래라 여기서 지킨다.
 */

// 하나도 못 그리면 만들지 않는다 — 출처 없는 원본이 나가는 것을 막는 자리다.
for (const wanted of [1, 3, 5]) {
  const decision = videoReadiness(wanted, 0);
  assert.equal(decision.make, false, `${wanted}장을 골랐는데 하나도 못 그리면 만들면 안 된다`);
  assert.ok(
    !decision.make && decision.message.includes("출처를 표기하지 못해"),
    "왜 안 만들었는지 출처 때문이라고 말해야 한다",
  );
}

// 일부만 못 그리면 나머지로 만들고, 장수가 달라진 것을 알린다.
const partial = videoReadiness(5, 3);
assert.equal(partial.make, true);
assert.ok(partial.make && partial.note.includes("고른 5장 중 2장을 불러오지 못해 3장으로"), partial.make ? partial.note : "");

// 다 그려졌으면 군더더기를 붙이지 않는다.
for (const count of [1, 3, 5]) {
  const whole = videoReadiness(count, count);
  assert.equal(whole.make, true);
  assert.equal(whole.make && whole.note, "", `${count}장이 다 들어갔으면 덧붙일 말이 없다`);
}

// 고른 것이 없으면 판단할 것도 없다 — 사진 없는 초안에서 단추가 눌리는 경우다.
assert.deepEqual(videoReadiness(0, 0), { make: true, note: "" });

console.log("숏폼 사진 여러 장 · 길이 계산 · 출처 실패 처리 통과");
