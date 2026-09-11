import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fitCardNewsEditorSize } from "../../src/features/content-studio/card-news-editor-size.ts";
import { cropRect } from "../../src/features/content-studio/card-news-crop.ts";

const packageJson = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
  dependencies?: Record<string, string>;
};
const editor = readFileSync(
  new URL("../../src/features/content-studio/fabric-card-news-editor.ts", import.meta.url),
  "utf8",
);
const studio = readFileSync(
  new URL("../../src/features/content-studio/content-studio.ts", import.meta.url),
  "utf8",
);
const routes = readFileSync(
  new URL("../../server/features/content-studio/content-studio-routes.ts", import.meta.url),
  "utf8",
);
const fontStore = readFileSync(
  new URL("../../server/features/content-studio/card-news-font-store.ts", import.meta.url),
  "utf8",
);

assert.ok(packageJson.dependencies?.fabric, "Fabric.js가 런타임 의존성에 있어야 한다");
assert.equal(packageJson.dependencies?.["@napi-rs/canvas"], undefined, "이전 서버 캔버스 의존성이 남아 있다");
for (const fabricClass of ["Canvas", "FabricImage", "Textbox", "Rect", "Circle", "Triangle", "PencilBrush"]) {
  assert.match(editor, new RegExp(`\\b${fabricClass}\\b`), `Fabric ${fabricClass} 도구가 연결되지 않았다`);
}
assert.match(editor, /splitByGrapheme: true/, "한글을 글자 단위로 나누는 설정이 빠졌다");
assert.doesNotMatch(editor, /backgroundColor: "rgba\(/, "문구 배경에 불투명한 색이 남아 있다");
assert.match(editor, /backgroundColor: "transparent"/, "문구 배경이 완전 투명하지 않다");
assert.match(editor, /fitCanvasToStage/, "편집 캔버스를 영역 안에 맞추는 계산이 없다");
assert.match(editor, /fitCardNewsEditorSize\(canvas, availableWidth\)/, "원본 비율 유지 계산을 쓰지 않는다");
assert.match(editor, /\{ cssOnly: true \}/, "표시 크기와 실제 이미지 픽셀 크기를 분리하지 않았다");
assert.match(editor, /originX: "left"[\s\S]*originY: "top"/, "배경 사진의 원점을 고정하지 않았다");
assert.match(editor, /font\/maplestory-light/, "편집기가 메이플스토리 글꼴 경로를 쓰지 않는다");
assert.match(editor, /FONT_FAMILIES/, "선택 가능한 글꼴 목록이 없다");
assert.match(editor, /fontSelect\.addEventListener\("change"/, "선택 문구의 글꼴 변경이 연결되지 않았다");
assert.match(editor, /toDataURL\(\{ format: "jpeg"/, "편집 결과를 JPEG로 내보내지 않는다");
assert.match(studio, /data-cut-action="edit"/, "카드 컷에 편집 진입 버튼이 없다");
for (const action of [
  "add-text",
  "add-rect",
  "add-circle",
  "add-triangle",
  "add-image",
  "toggle-draw",
  "layer-back",
  "layer-front",
  "duplicate",
  "remove-object",
]) {
  assert.match(studio, new RegExp(`data-card-editor-action="${action}"`), `${action} 편집 도구가 없다`);
}
assert.match(studio, /data-card-editor-file/, "로컬 이미지 선택 입력이 없다");
assert.match(studio, /data-card-editor-guide/, "SNS 잘림 가이드 선택기가 없다");
assert.match(studio, /data-card-editor-font/, "선택 문구의 글꼴 선택기가 없다");
assert.match(studio, /guides: CHANNELS\.flatMap/, "가이드가 실제 배포 채널 규격에서 만들어지지 않는다");
assert.match(editor, /MAXIMUM_ADDED_IMAGE_BYTES/, "추가 이미지 용량 상한이 없다");
assert.match(editor, /canvas\.moveObjectTo/, "레이어 순서 변경이 연결되지 않았다");
assert.match(editor, /source\.clone\(\)/, "오브젝트 복제가 연결되지 않았다");
assert.match(editor, /excludeFromExport: true/, "잘림 가이드가 결과물에서 제외되지 않는다");
assert.match(editor, /exportImageWithoutGuide/, "저장할 때 잘림 가이드를 숨기지 않는다");
assert.match(studio, /createFabricCardNewsEditor/, "스튜디오에 Fabric 편집기가 연결되지 않았다");
assert.match(studio, /storeAttributedImage\(image\)/, "편집 결과가 기존 미디어 저장 경로를 거치지 않는다");
assert.doesNotMatch(studio, /text-overlay|addTextToCardNews/, "이전 문구 합성 UI가 남아 있다");
assert.match(routes, /font\/maplestory-light/, "서버의 글꼴 제공 경로가 없다");
assert.match(fontStore, /fonts\/Maplestory_Light\.ttf/, "서버 글꼴 파일명이 Maplestory_Light.ttf가 아니다");
assert.ok(
  existsSync(new URL("../../fonts/Maplestory_Light.ttf", import.meta.url)),
  "fonts/Maplestory_Light.ttf 파일이 없다",
);

for (const source of [
  { width: 1600, height: 900 },
  { width: 900, height: 1600 },
  { width: 1600, height: 480 },
]) {
  const fitted = fitCardNewsEditorSize(source, 520);
  assert.ok(fitted.width <= 520, "편집 사진이 가용 폭을 넘어가 잘린다");
  assert.ok(
    Math.abs((fitted.width / fitted.height) - (source.width / source.height)) < 1e-10,
    "편집 사진의 비율이 달라졌다",
  );
}

const landscapeToStory = cropRect(
  { width: 1600, height: 900 },
  { width: 1080, height: 1920 },
  "center",
);
assert.equal(landscapeToStory.height, 900);
assert.ok(landscapeToStory.width < 1600, "스토리 규격에서 잘리는 좌우 영역이 표시되지 않는다");
assert.ok(landscapeToStory.x > 0, "가운데 크롭이 한쪽으로 치우쳤다");

const portraitToFacebook = cropRect(
  { width: 900, height: 1600 },
  { width: 1200, height: 630 },
  "center",
);
assert.equal(portraitToFacebook.width, 900);
assert.ok(portraitToFacebook.height < 1600, "페이스북 규격에서 잘리는 위아래 영역이 표시되지 않는다");

console.log("Fabric.js 카드뉴스 오브젝트 편집 · 한글 글꼴 · 사진 비율 검사 통과");
