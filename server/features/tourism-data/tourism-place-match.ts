export type TourismSearchItem = {
  contentid?: unknown;
  contenttypeid?: unknown;
  title?: unknown;
  addr1?: unknown;
  addr2?: unknown;
  mapx?: unknown;
  mapy?: unknown;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

export function placeKeyword(title: string): string {
  return title
    .replace(/\s*[([]\s*\d+\s*[)\]]\s*$/u, "")
    .replace(/\s+\d+\s*$/u, "")
    .trim();
}

function normalizedMatchText(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/[^\p{L}\p{N}]/gu, "");
}

function locationTokens(value: string): string[] {
  return value
    .split(/\s+/u)
    .map((token) => normalizedMatchText(token))
    .filter((token) => token.length >= 2 && token !== "대한민국");
}

export function matchingPlace(
  items: Record<string, unknown>[],
  photoTitle: string,
  photoLocation: string,
): TourismSearchItem | undefined {
  const wantedTitle = normalizedMatchText(placeKeyword(photoTitle));
  const wantedLocation = locationTokens(photoLocation);
  const scored = items.flatMap((raw) => {
    const item = raw as TourismSearchItem;
    const candidateTitle = normalizedMatchText(text(item.title));
    if (!wantedTitle || !candidateTitle) return [];

    const exactTitle = candidateTitle === wantedTitle;
    const relatedTitle = candidateTitle.includes(wantedTitle) || wantedTitle.includes(candidateTitle);
    if (!exactTitle && !relatedTitle) return [];

    const address = normalizedMatchText(`${text(item.addr1)} ${text(item.addr2)}`);
    const locationMatches = wantedLocation.filter((token) => address.includes(token)).length;
    const score = (exactTitle ? 100 : 60) + locationMatches * 8;
    return [{ item, score, locationMatches }];
  }).sort((left, right) => right.score - left.score);

  const best = scored[0];
  if (!best) return undefined;
  if (wantedLocation.length >= 2 && best.locationMatches === 0) return undefined;
  return best.item;
}
