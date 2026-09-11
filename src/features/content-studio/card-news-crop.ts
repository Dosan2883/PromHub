export type CardNewsCropAnchor = "start" | "center" | "end";

export type CardNewsCropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** SNS 목표 비율로 cover 할 때 원본에서 실제로 남는 영역을 구한다. */
export function cropRect(
  source: { width: number; height: number },
  target: { width: number; height: number },
  anchor: CardNewsCropAnchor,
): CardNewsCropRect {
  const scale = Math.max(target.width / source.width, target.height / source.height);
  const width = Math.min(source.width, target.width / scale);
  const height = Math.min(source.height, target.height / scale);
  const factor = anchor === "start" ? 0 : anchor === "end" ? 1 : 0.5;
  return { x: (source.width - width) * factor, y: (source.height - height) * factor, width, height };
}
