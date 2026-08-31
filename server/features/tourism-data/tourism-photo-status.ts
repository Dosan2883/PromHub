export type TourismPhotoStatus = {
  status: "available" | "missing" | "error";
  statusCode?: number;
};

type PhotoRequest = (url: URL, init: RequestInit) => Promise<Response>;

const TOURISM_PHOTO_HOST = "tong.visitkorea.or.kr";

export function isTourismPhotoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && url.hostname === TOURISM_PHOTO_HOST
      && (url.port === "" || url.port === "443");
  } catch {
    return false;
  }
}

export async function checkTourismPhotoStatus(
  imageUrl: string,
  request: PhotoRequest = fetch,
): Promise<TourismPhotoStatus> {
  if (!isTourismPhotoUrl(imageUrl)) return { status: "error" };

  try {
    const response = await request(new URL(imageUrl), {
      method: "GET",
      headers: { Accept: "image/*" },
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    await response.body?.cancel().catch(() => undefined);

    if (response.status === 404) return { status: "missing", statusCode: 404 };
    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    if (response.ok && contentType.startsWith("image/")) {
      return { status: "available", statusCode: response.status };
    }
    return { status: "error", statusCode: response.status };
  } catch {
    return { status: "error" };
  }
}
