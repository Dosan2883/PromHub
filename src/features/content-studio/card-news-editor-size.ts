export type CardNewsEditorSize = {
  width: number;
  height: number;
};

/** 원본 비율을 유지하면서 편집 영역 안에 사진 전체가 들어오는 CSS 표시 크기를 구한다. */
export function fitCardNewsEditorSize(
  source: CardNewsEditorSize,
  availableWidth: number,
  maximumWidth = 760,
): CardNewsEditorSize {
  if (source.width <= 0 || source.height <= 0 || availableWidth <= 0 || maximumWidth <= 0) {
    return { width: 1, height: 1 };
  }
  const scale = Math.min(1, availableWidth / source.width, maximumWidth / source.width);
  return {
    width: source.width * scale,
    height: source.height * scale,
  };
}
