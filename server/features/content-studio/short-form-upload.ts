/** 담당자가 올리는 완성 MP4의 최대 크기. 화면의 상한과 같은 값이어야 한다. */
export const MAXIMUM_SHORT_FORM_UPLOAD_BYTES = 64 * 1024 * 1024;

/** 확장자와 Content-Type을 속여도 통과하지 않도록 MP4 컨테이너의 ftyp 상자를 확인한다. */
export function isMp4Video(body: Buffer): boolean {
  return body.byteLength >= 12 && body.subarray(4, 8).toString("latin1") === "ftyp";
}
