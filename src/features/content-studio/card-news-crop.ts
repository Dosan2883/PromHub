export type CardNewsCropAnchor = "start" | "center" | "end";
export type CardNewsCropPosition = CardNewsCropAnchor | number;

export type CardNewsCropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** 단추식 위치와 마우스로 정한 연속 위치를 같은 0~1 좌표로 바꾼다. */
export function cropPositionFactor(position: CardNewsCropPosition): number {
  if (typeof position === "number") return Math.min(1, Math.max(0, position));
  return position === "start" ? 0 : position === "end" ? 1 : 0.5;
}

/** SNS 목표 비율로 cover 할 때 원본에서 실제로 남는 영역을 구한다. */
export function cropRect(
  source: { width: number; height: number },
  target: { width: number; height: number },
  position: CardNewsCropPosition,
): CardNewsCropRect {
  const scale = Math.max(target.width / source.width, target.height / source.height);
  const width = Math.min(source.width, target.width / scale);
  const height = Math.min(source.height, target.height / scale);
  const factor = cropPositionFactor(position);
  return { x: (source.width - width) * factor, y: (source.height - height) * factor, width, height };
}
