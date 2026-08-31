import assert from "node:assert/strict";
import {
  checkTourismPhotoStatus,
  isTourismPhotoUrl,
} from "../../server/features/tourism-data/tourism-photo-status.ts";

const PHOTO_URL = "https://tong.visitkorea.or.kr/cms/resource/example.jpg";

assert.equal(isTourismPhotoUrl(PHOTO_URL), true);
assert.equal(isTourismPhotoUrl("http://tong.visitkorea.or.kr/cms/resource/example.jpg"), false);
assert.equal(isTourismPhotoUrl("https://example.com/cms/resource/example.jpg"), false);
assert.equal(isTourismPhotoUrl("not-a-url"), false);

const responseFor = (status: number, contentType: string) => async (): Promise<Response> => new Response(null, {
  status,
  headers: { "content-type": contentType },
});

assert.deepEqual(
  await checkTourismPhotoStatus(PHOTO_URL, responseFor(404, "text/html")),
  { status: "missing", statusCode: 404 },
);
assert.deepEqual(
  await checkTourismPhotoStatus(PHOTO_URL, responseFor(503, "text/html")),
  { status: "error", statusCode: 503 },
);
assert.deepEqual(
  await checkTourismPhotoStatus(PHOTO_URL, responseFor(200, "image/jpeg")),
  { status: "available", statusCode: 200 },
);
assert.deepEqual(
  await checkTourismPhotoStatus(PHOTO_URL, responseFor(200, "text/html")),
  { status: "error", statusCode: 200 },
);

console.log("관광사진 404 숨김·기타 오류 분기 통과");
