import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * 관광 데이터 화면의 지역 목록이 화면을 깨뜨릴 모양인지 본다.
 *
 * 검색해서 몇 장이 나오는지는 여기서 보지 않는다 — 그것은 관광공사 자료에 달린 값이라
 * 이 저장소를 고치지 않아도 달라지고, 검증이 바깥 API와 키에 매달리게 된다.
 * 여기서는 목록 자체의 규칙만 본다. 결과 수는 region-data.ts 주석의 방법으로 따로 확인한다.
 */
const SRC = fs.readFileSync("src/features/gallery/region-data.ts", "utf8");

/** 실제 배포되는 파일을 그대로 불러온다. 타입만 있고 import가 없어 그대로 옮겨 쓸 수 있다. */
const file = path.join(os.tmpdir(), "extracted-gallery-regions.mts");
fs.writeFileSync(file, SRC, "utf8");
const { GALLERY_REGIONS } = await import(pathToFileURL(file).href);
fs.unlinkSync(file);

/** gallery.ts의 ALL_REGIONS. 시/도 이름이 이 값과 같으면 「전체」 칩과 구분되지 않는다. */
const ALL_REGIONS = "전체";

assert.ok(Array.isArray(GALLERY_REGIONS), "GALLERY_REGIONS는 배열이어야 한다");
assert.equal(GALLERY_REGIONS.length, 16, "시/도는 16개여야 한다(광주는 전남과 합쳐져 있다)");

const labels = new Set<string>();
for (const region of GALLERY_REGIONS) {
  const at = `[${region.label}]`;

  assert.ok(region.label, `${at} label이 비어 있다`);
  assert.notEqual(region.label, ALL_REGIONS, `${at} 시/도 이름이 「전체」와 같아 칩이 겹친다`);
  assert.ok(!labels.has(region.label), `${at} 시/도 이름이 겹친다 — 칩 두 개가 함께 눌린 것으로 보인다`);
  labels.add(region.label);

  // query는 시/군/구 이름 앞에 공백으로 이어 붙는다. 양끝에 공백이 있으면 검색어가 어긋난다.
  assert.ok(region.query, `${at} query가 비어 있다`);
  assert.equal(region.query, region.query.trim(), `${at} query 양끝에 공백이 있다`);

  assert.ok(Array.isArray(region.districts), `${at} districts는 배열이어야 한다`);

  /**
   * 합쳐진 지역의 시/군/구도 같은 줄에 함께 놓이므로 한 묶음으로 본다.
   * 이름이 겹치면 gallery.ts 가 어느 쪽 검색어를 쓸지 고르지 못한다 — 이름으로 찾기 때문이다.
   */
  const districts = new Set<string>();
  const all = [
    ...region.districts,
    ...(region.merged ?? []).flatMap((part: { districts: string[] }) => part.districts),
  ];
  for (const district of all) {
    assert.ok(district, `${at} 빈 시/군/구 이름이 있다`);
    assert.equal(district, district.trim(), `${at} ${district} 양끝에 공백이 있다`);
    assert.ok(!districts.has(district), `${at} 시/군/구 ${district}가 겹친다 — 검색어를 고를 수 없다`);
    districts.add(district);
  }

  for (const part of region.merged ?? []) {
    assert.ok(part.query, `${at} 합쳐진 지역의 query가 비어 있다`);
    assert.equal(part.query, part.query.trim(), `${at} 합쳐진 지역의 query 양끝에 공백이 있다`);
    assert.ok(part.districts.length > 0, `${at} 합쳐진 지역에 시/군/구가 없다`);
    // label 이 없으면 「광주 전체」 칩이 서지 않아, 시 단위로만 적힌 사진에 닿을 길이 없어진다.
    assert.ok(part.label, `${at} 합쳐진 지역의 label이 비어 있다 — 「○○ 전체」 칩이 서지 않는다`);
    assert.ok(
      !districts.has(`${part.label} 전체`),
      `${at} 「${part.label} 전체」가 시/군/구 이름과 겹친다`,
    );
  }
}

/**
 * 광주는 전남과 한 칩이어야 한다 — 계정의 소속 지자체(「전남광주통합특별시」)와 범위가 같아야
 * 홍보물을 만든 지역과 사진을 고르는 지역이 어긋나지 않는다.
 */
const gwangju = GALLERY_REGIONS.find((r: { label: string }) => r.label === "전남·광주");
assert.ok(gwangju, "전남·광주 칩이 없다");
assert.ok(
  (gwangju.merged ?? []).some((p: { districts: string[] }) => p.districts.includes("광산구")),
  "광주의 시/군/구가 전남·광주 칩에 담겨 있지 않다",
);
assert.ok(
  !GALLERY_REGIONS.some((r: { label: string }) => r.label === "광주"),
  "광주가 아직 따로 있다 — 전남과 합쳐야 한다",
);

/**
 * 여러 시/도에 같은 이름의 구가 있다는 사실 자체를 못 박아 둔다.
 * 이것이 사실이라서 gallery.ts가 검색어에 시/도 이름을 앞에 붙인다 —
 * 붙이지 않으면 서울 중구를 눌러도 부산·대구의 중구가 섞여 나온다.
 */
const seen = new Map<string, string[]>();
for (const region of GALLERY_REGIONS) {
  for (const district of region.districts) {
    seen.set(district, [...(seen.get(district) ?? []), region.label]);
  }
}
const shared = [...seen].filter(([, owners]) => owners.length > 1);
assert.ok(
  shared.length > 0,
  "여러 시/도가 함께 쓰는 시/군/구 이름이 하나도 없다 — 시/도를 앞에 붙이는 이유가 사라졌는지 확인이 필요하다",
);
assert.ok(
  seen.get("중구")!.length >= 4,
  "「중구」는 여러 시/도에 있어야 한다 — 목록이 잘못 줄었는지 확인이 필요하다",
);

console.log(
  `gallery regions OK — 시/도 ${GALLERY_REGIONS.length}개, `
  + `시/군/구 ${seen.size}종(이름이 겹치는 것 ${shared.length}종)`,
);
