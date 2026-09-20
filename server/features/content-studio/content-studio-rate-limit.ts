type LimitRule = { maximum: number; windowMs: number };

const rules = new Map<string, LimitRule>([
  ["/api/content-studio/source-image", { maximum: 60, windowMs: 5 * 60 * 1_000 }],
  ["/api/content-studio/models", { maximum: 30, windowMs: 5 * 60 * 1_000 }],
  ["/api/content-studio/copy", { maximum: 20, windowMs: 15 * 60 * 1_000 }],
  ["/api/content-studio/card-news", { maximum: 10, windowMs: 15 * 60 * 1_000 }],
]);

const requests = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 20_000;

/** 요청을 기록하고 허용이면 0, 제한을 넘으면 다시 시도할 때까지의 초를 돌려준다. */
export function consumeContentStudioRequest(userId: string, pathname: string, now = Date.now()): number {
  const rule = rules.get(pathname);
  if (!rule) return 0;
  const key = `${userId}\u0000${pathname}`;
  const recent = (requests.get(key) ?? []).filter((timestamp) => timestamp > now - rule.windowMs);
  if (recent.length >= rule.maximum) {
    return Math.max(1, Math.ceil((recent[0] + rule.windowMs - now) / 1_000));
  }
  recent.push(now);
  requests.set(key, recent);
  while (requests.size > MAX_TRACKED_KEYS) requests.delete(requests.keys().next().value as string);
  return 0;
}
