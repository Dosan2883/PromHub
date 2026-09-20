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
  "toggle-emoji",
  "toggle-draw",
  "toggle-eraser",
  "layer-back",
  "layer-front",
  "duplicate",
  "remove-object",
]) {
  assert.match(studio, new RegExp(`data-card-editor-action="${action}"`), `${action} 편집 도구가 없다`);
}
assert.match(studio, /data-card-editor-file/, "로컬 이미지 선택 입력이 없다");
assert.match(studio, /data-card-editor-brush-color/, "펜 색상 선택기가 없다");
assert.match(studio, /data-card-editor-emoji="😀"/, "이모지 선택 팔레트가 없다");
assert.match(studio, /aria-controls="card-editor-emoji-panel"/, "이모지 버튼과 팔레트의 접근성 연결이 없다");
assert.ok((studio.match(/data-card-editor-emoji=/g) ?? []).length >= 30, "선택 가능한 이모지가 충분하지 않다");
assert.match(studio, /data-card-editor-guide/, "SNS 잘림 가이드 선택기가 없다");
assert.doesNotMatch(studio, /data-card-editor-anchor=/, "편집기에 이전 단추식 배포 위치 선택기가 남아 있다");
assert.match(studio, /updateGuidePosition: \(\{ cutIndex, guideId, position \}\)/, "편집기의 마우스 배포 위치가 스튜디오 상태에 연결되지 않았다");
assert.match(studio, /anchors\.set\(anchorKey\(guideId, cutIndex\), position\)/, "마우스로 정한 배포 위치가 채널·컷별로 저장되지 않는다");
// ⚠️ 숏폼 검사는 여기서 뺐다 — 숏폼은 컷으로 만들지 않고 만들어 둔 MP4 를 올린다(`6df158c`).
//    「다시 생기지 않는다」는 verify-short-form.ts 가 지킨다.
assert.match(studio, /data-card-editor-font/, "선택 문구의 글꼴 선택기가 없다");
assert.match(studio, /guides: CHANNELS\.flatMap/, "가이드가 실제 배포 채널 규격에서 만들어지지 않는다");
assert.match(editor, /MAXIMUM_ADDED_IMAGE_BYTES/, "추가 이미지 용량 상한이 없다");
assert.match(editor, /targetCanvas\.bringObjectForward\(object\)/, "앞으로 레이어 이동이 Fabric 스택에 연결되지 않았다");
assert.match(editor, /targetCanvas\.sendObjectBackwards\(object\)/, "뒤로 레이어 이동이 Fabric 스택에 연결되지 않았다");
assert.match(editor, /const editableObjects = \(\)/, "배경과 SNS 가이드를 제외한 편집 레이어 목록이 없다");
assert.match(editor, /const next = direction === "front" \? objects\[index \+ 1\] : objects\[index - 1\]/, "앞·뒤 이동이 편집 오브젝트 사이에서 한 단계씩 동작하지 않는다");
assert.match(editor, /targetCanvas\.remove\(\.\.\.attachedGuides\)/, "레이어 이동 중 SNS 가이드가 편집 스택에서 분리되지 않는다");
assert.match(editor, /targetCanvas\.add\(\.\.\.attachedGuides\)/, "레이어 이동 뒤 SNS 가이드가 복원되지 않는다");
assert.match(editor, /targetCanvas\.renderAll\(\)/, "레이어 이동 결과가 편집 화면에 즉시 그려지지 않는다");
assert.match(editor, /source\.clone\(\)/, "오브젝트 복제가 연결되지 않았다");
assert.match(editor, /moveObjectTo\(clone, sourceIndex \+ 1\)/, "복제본이 원본 바로 위 레이어에 놓이지 않는다");
assert.match(editor, /const addEmoji = \(value: string\)/, "이모지를 Fabric 오브젝트로 추가하는 함수가 없다");
assert.match(editor, /fontFamily: FONT_FAMILIES\.emoji/, "이모지용 글꼴 스택이 적용되지 않았다");
assert.match(editor, /addObject\(emoji\)/, "이모지가 이동·확대·회전 가능한 오브젝트로 추가되지 않는다");
assert.match(editor, /brush\.color = tool === "eraser"/, "펜과 지우개 브러시가 구분되지 않는다");
assert.match(editor, /brushColorInput\.addEventListener\("input"/, "펜 색상 변경이 브러시에 연결되지 않았다");
assert.match(editor, /drawnPaths\.has\(object\)/, "지우개가 자유 그리기 선만 대상으로 삼지 않는다");
assert.match(editor, /canvas\?\.remove\(path, \.\.\.erased\)/, "지우개로 문지른 선을 제거하지 않는다");
assert.match(editor, /excludeFromExport: true/, "잘림 가이드가 결과물에서 제외되지 않는다");
assert.match(editor, /canvas\.on\("object:moving"/, "SNS 배포 영역의 마우스 드래그가 연결되지 않았다");
assert.match(editor, /dependencies\.updateGuidePosition/, "마우스로 바꾼 SNS 배포 위치 콜백이 실행되지 않는다");
assert.match(editor, /hoverCursor: axis === "horizontal" \? "ew-resize" : "ns-resize"/, "드래그 방향을 알려 주는 마우스 커서가 없다");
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

const draggedLandscape = cropRect(
  { width: 1600, height: 900 },
  { width: 1080, height: 1920 },
  0.25,
);
assert.ok(
  Math.abs(draggedLandscape.x - (1600 - draggedLandscape.width) * 0.25) < 1e-10,
  "마우스로 정한 연속 배포 위치가 크롭 좌표에 반영되지 않는다",
);

const portraitToFacebook = cropRect(
  { width: 900, height: 1600 },
  { width: 1200, height: 630 },
  "center",
);
assert.equal(portraitToFacebook.width, 900);
assert.ok(portraitToFacebook.height < 1600, "페이스북 규격에서 잘리는 위아래 영역이 표시되지 않는다");

console.log("Fabric.js 카드뉴스 오브젝트 편집 · 한글 글꼴 · 사진 비율 검사 통과");
