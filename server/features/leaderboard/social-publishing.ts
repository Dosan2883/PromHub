import {
  SOCIAL_PUBLISH_SCOPE,
  readSocialProviderConfigs,
  refreshSocialConnection,
} from "./social-oauth.js";
import {
  readSocialConnections,
  upsertSocialConnection,
  type SocialConnection,
} from "./social-store.js";
import type { SocialPlatform } from "./types.js";

export type SocialPublishStatus = "published" | "failed" | "manual";

export type SocialPublishResult = {
  channel: string;
  platform: SocialPlatform | "promhub" | "manual";
  status: SocialPublishStatus;
  message: string;
  remoteId?: string;
  remoteUrl?: string;
};

export type PublishableSocialPost = {
  title: string;
  content: string;
  generation?: {
    hashtags: string[];
  };
  media?: {
    shortFormVideoUrl?: string;
  };
};

type PublishDependencies = {
  dataDirectory: string;
  publicApiOrigin: string;
  socialTokenSecret?: string;
};

const META_GRAPH_VERSION = process.env.PROMHUB_META_GRAPH_VERSION?.trim() || "v23.0";

const PLATFORM_NAMES: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
};

const CHANNEL_PLATFORMS: Partial<Record<string, SocialPlatform>> = {
  "instagram-feed": "instagram",
  "instagram-story": "instagram",
  shortform: "youtube",
  facebook: "facebook",
  x: "x",
};

const MANUAL_CHANNEL_MESSAGES: Record<string, string> = {
  kakao: "카카오톡 채널은 공개 게시 API 연결이 없어 파일을 내려받아 직접 올려야 합니다.",
  youtube: "YouTube Data API는 커뮤니티 게시물 생성을 지원하지 않아 파일을 직접 올려야 합니다.",
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

function apiError(body: Record<string, unknown>, status: number): string {
  const nested = record(body.error);
  const errors = Array.isArray(body.errors) ? body.errors.map(record) : [];
  return stringValue(nested.message)
    ?? stringValue(body.error_description)
    ?? stringValue(body.message)
    ?? stringValue(errors[0]?.detail)
    ?? `SNS 게시 요청에 실패했습니다. (${status})`;
}

async function fetchJson(url: string | URL, init?: RequestInit, timeout = 30_000): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(timeout) });
  const body = record(await response.json().catch(() => ({})));
  if (!response.ok) throw new Error(apiError(body, response.status));
  return body;
}

function publicHttpsUrl(value: string | undefined, publicApiOrigin: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, publicApiOrigin);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 서버가 직접 내려받아 YouTube로 흘려보낼 영상 주소. 우리가 만든 것만 받는다.
 *
 * ⚠️ `.amazonaws.com` 으로만 걸러서는 부족하다 — S3 버킷도 API Gateway 주소도 누구나 만들 수 있어
 * 그 조건이면 남의 것도 통과한다. 렌더 서비스가 쓰는 이름까지 함께 본다.
 * content-studio-routes.ts의 isRenderOutputUrl과 같은 기준이어야 한다.
 */
function uploadableVideoUrl(value: string | undefined, publicApiOrigin: string): string | undefined {
  const resolved = publicHttpsUrl(value, publicApiOrigin);
  if (!resolved) return undefined;
  const url = new URL(resolved);
  const ownHost = new URL(publicApiOrigin).hostname;
  const allowed = url.hostname === ownHost
    || url.hostname.endsWith(".shotstack.io")
    || (url.hostname.startsWith("shotstack-") && url.hostname.endsWith(".amazonaws.com"));
  return allowed ? url.href : undefined;
}

function captionFor(post: PublishableSocialPost, maximumLength: number): string {
  const tags = (post.generation?.hashtags ?? [])
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => tag.startsWith("#") ? tag : `#${tag}`);
  const text = [post.content.trim(), tags.join(" ")].filter(Boolean).join("\n\n");
  return Array.from(text).slice(0, maximumLength).join("");
}

function xText(post: PublishableSocialPost): string {
  const source = captionFor(post, 2_000);
  let weight = 0;
  let output = "";
  for (const character of Array.from(source)) {
    const code = character.codePointAt(0) ?? 0;
    const nextWeight = code > 0x10ff ? 2 : 1;
    if (weight + nextWeight > 276) break;
    output += character;
    weight += nextWeight;
  }
  return output.trim();
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForInstagramContainer(containerId: string, accessToken: string): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const url = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/${containerId}`);
    url.search = new URLSearchParams({ fields: "status_code", access_token: accessToken }).toString();
    const status = stringValue((await fetchJson(url)).status_code);
    if (status === "FINISHED" || status === "PUBLISHED") return;
    if (status === "ERROR" || status === "EXPIRED") throw new Error(`Instagram 미디어 처리에 실패했습니다. (${status})`);
    await delay(1_500);
  }
  throw new Error("Instagram 미디어 처리 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.");
}

async function publishInstagram(
  channel: string,
  connection: SocialConnection,
  post: PublishableSocialPost,
  imageUrl: string,
): Promise<{ remoteId: string; remoteUrl?: string }> {
  const createUrl = `https://graph.instagram.com/${META_GRAPH_VERSION}/${connection.accountId}/media`;
  const createBody = new URLSearchParams({ image_url: imageUrl, access_token: connection.accessToken });
  if (channel === "instagram-story") createBody.set("media_type", "STORIES");
  else createBody.set("caption", captionFor(post, 2_200));
  const containerId = stringValue((await fetchJson(createUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: createBody,
  })).id);
  if (!containerId) throw new Error("Instagram이 미디어 컨테이너 ID를 반환하지 않았습니다.");
  await waitForInstagramContainer(containerId, connection.accessToken);

  const publishUrl = `https://graph.instagram.com/${META_GRAPH_VERSION}/${connection.accountId}/media_publish`;
  const remoteId = stringValue((await fetchJson(publishUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ creation_id: containerId, access_token: connection.accessToken }),
  })).id);
  if (!remoteId) throw new Error("Instagram이 게시물 ID를 반환하지 않았습니다.");

  try {
    const detailUrl = new URL(`https://graph.instagram.com/${META_GRAPH_VERSION}/${remoteId}`);
    detailUrl.search = new URLSearchParams({ fields: "permalink", access_token: connection.accessToken }).toString();
    const remoteUrl = stringValue((await fetchJson(detailUrl)).permalink);
    return { remoteId, ...(remoteUrl ? { remoteUrl } : {}) };
  } catch {
    return { remoteId };
  }
}

async function publishFacebook(
  connection: SocialConnection,
  post: PublishableSocialPost,
  imageUrl?: string,
): Promise<{ remoteId: string }> {
  const endpoint = imageUrl ? "photos" : "feed";
  const body = new URLSearchParams({ access_token: connection.accessToken });
  if (imageUrl) {
    body.set("url", imageUrl);
    body.set("caption", captionFor(post, 20_000));
  } else {
    body.set("message", captionFor(post, 20_000));
  }
  const result = await fetchJson(`https://graph.facebook.com/${META_GRAPH_VERSION}/${connection.accountId}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const remoteId = stringValue(result.post_id) ?? stringValue(result.id);
  if (!remoteId) throw new Error("Facebook이 게시물 ID를 반환하지 않았습니다.");
  return { remoteId };
}

async function publishX(connection: SocialConnection, post: PublishableSocialPost): Promise<{ remoteId: string; remoteUrl: string }> {
  const text = xText(post);
  if (!text) throw new Error("X에 게시할 본문이 없습니다.");
  const result = await fetchJson("https://api.x.com/2/tweets", {
    method: "POST",
    headers: { Authorization: `Bearer ${connection.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const remoteId = stringValue(record(result.data).id);
  if (!remoteId) throw new Error("X가 게시물 ID를 반환하지 않았습니다.");
  return { remoteId, remoteUrl: `https://x.com/${connection.handle.replace(/^@/, "")}/status/${remoteId}` };
}

async function publishYouTube(
  connection: SocialConnection,
  post: PublishableSocialPost,
  videoUrl: string,
): Promise<{ remoteId: string; remoteUrl: string }> {
  const transferSignal = AbortSignal.timeout(10 * 60_000);
  // ⚠️ 리다이렉트를 따라가면 위에서 호스트를 확인한 의미가 없어진다 —
  // 허용된 주소가 다른 곳으로 넘겨 버리면 서버가 아무 데나 대신 요청하는 창구가 된다.
  const source = await fetch(videoUrl, { redirect: "error", signal: transferSignal });
  if (!source.ok || !source.body) throw new Error(`숏폼 영상을 가져오지 못했습니다. (${source.status})`);
  const contentType = source.headers.get("content-type")?.split(";", 1)[0] || "video/mp4";
  if (!contentType.startsWith("video/") && contentType !== "application/octet-stream") {
    throw new Error("YouTube에 올릴 파일이 영상 형식이 아닙니다.");
  }
  const contentLength = source.headers.get("content-length");
  if (contentLength && Number(contentLength) > 512 * 1024 * 1024) throw new Error("YouTube 업로드 영상은 512MB 이하여야 합니다.");

  const metadata = {
    snippet: {
      title: Array.from(post.title.trim()).slice(0, 100).join(""),
      description: captionFor(post, 5_000),
      categoryId: "19",
    },
    status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
  };
  const initialize = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${connection.accessToken}`,
      "Content-Type": "application/json; charset=utf-8",
      "X-Upload-Content-Type": contentType,
      ...(contentLength ? { "X-Upload-Content-Length": contentLength } : {}),
    },
    body: JSON.stringify(metadata),
    signal: AbortSignal.timeout(30_000),
  });
  if (!initialize.ok) {
    const body = record(await initialize.json().catch(() => ({})));
    throw new Error(apiError(body, initialize.status));
  }
  const uploadUrl = initialize.headers.get("location");
  if (!uploadUrl) throw new Error("YouTube가 업로드 주소를 반환하지 않았습니다.");

  const uploadInit: RequestInit & { duplex: "half" } = {
    method: "PUT",
    headers: { "Content-Type": contentType, ...(contentLength ? { "Content-Length": contentLength } : {}) },
    body: source.body,
    duplex: "half",
    signal: transferSignal,
  };
  const uploaded = await fetch(uploadUrl, uploadInit);
  const result = record(await uploaded.json().catch(() => ({})));
  if (!uploaded.ok) throw new Error(apiError(result, uploaded.status));
  const remoteId = stringValue(result.id);
  if (!remoteId) throw new Error("YouTube가 업로드한 영상 ID를 반환하지 않았습니다.");
  return { remoteId, remoteUrl: `https://youtu.be/${remoteId}` };
}

async function publishChannel(
  channel: string,
  connection: SocialConnection,
  post: PublishableSocialPost,
  assets: Record<string, string>,
  publicApiOrigin: string,
): Promise<{ remoteId: string; remoteUrl?: string }> {
  if (channel === "instagram-feed" || channel === "instagram-story") {
    const imageUrl = publicHttpsUrl(assets[channel], publicApiOrigin);
    if (!imageUrl) throw new Error("Instagram에 게시할 공개 HTTPS JPEG 이미지가 없습니다.");
    return publishInstagram(channel, connection, post, imageUrl);
  }
  if (channel === "facebook") {
    return publishFacebook(connection, post, publicHttpsUrl(assets.facebook, publicApiOrigin));
  }
  if (channel === "x") return publishX(connection, post);
  const videoUrl = uploadableVideoUrl(post.media?.shortFormVideoUrl, publicApiOrigin);
  if (!videoUrl) throw new Error("YouTube에 업로드할 숏폼 영상이 없습니다.");
  return publishYouTube(connection, post, videoUrl);
}

export async function publishConnectedSocialChannels(
  userId: string,
  post: PublishableSocialPost,
  channels: string[],
  assets: Record<string, string>,
  dependencies: PublishDependencies,
): Promise<SocialPublishResult[]> {
  const connections = dependencies.socialTokenSecret
    ? (await readSocialConnections(dependencies.dataDirectory, dependencies.socialTokenSecret))
      .filter((connection) => connection.userId === userId)
    : [];
  const connectionByPlatform = new Map(connections.map((connection) => [connection.platform, connection]));
  const configs = readSocialProviderConfigs(dependencies.publicApiOrigin, dependencies.socialTokenSecret);
  const results: SocialPublishResult[] = [];

  for (const channel of channels) {
    if (channel === "promhub") {
      results.push({ channel, platform: "promhub", status: "published", message: "PromHub 자체 피드에 게시했습니다." });
      continue;
    }
    const manualMessage = MANUAL_CHANNEL_MESSAGES[channel];
    if (manualMessage) {
      results.push({ channel, platform: "manual", status: "manual", message: manualMessage });
      continue;
    }
    const platform = CHANNEL_PLATFORMS[channel];
    if (!platform) {
      results.push({ channel, platform: "manual", status: "manual", message: "이 채널은 파일을 내려받아 직접 올려야 합니다." });
      continue;
    }
    const storedConnection = connectionByPlatform.get(platform);
    if (!storedConnection) {
      results.push({
        channel,
        platform,
        status: "failed",
        message: `${PLATFORM_NAMES[platform]} 계정 연결이 필요합니다. 성과 화면의 계정 관리에서 연결해 주세요.`,
      });
      continue;
    }
    if (!storedConnection.scopes.includes(SOCIAL_PUBLISH_SCOPE[platform])) {
      results.push({
        channel,
        platform,
        status: "failed",
        message: `${PLATFORM_NAMES[platform]} 게시 권한이 없습니다. 성과 화면의 계정 관리에서 다시 연결해 주세요.`,
      });
      continue;
    }
    try {
      const connection = await refreshSocialConnection(storedConnection, configs[platform]);
      if (dependencies.socialTokenSecret && connection.updatedAt !== storedConnection.updatedAt) {
        await upsertSocialConnection(dependencies.dataDirectory, dependencies.socialTokenSecret, connection);
        connectionByPlatform.set(platform, connection);
      }
      const published = await publishChannel(channel, connection, post, assets, dependencies.publicApiOrigin);
      results.push({
        channel,
        platform,
        status: "published",
        message: `${PLATFORM_NAMES[platform]}에 실제로 게시했습니다.`,
        remoteId: published.remoteId,
        ...(published.remoteUrl ? { remoteUrl: published.remoteUrl } : {}),
      });
    } catch (error) {
      results.push({
        channel,
        platform,
        status: "failed",
        message: error instanceof Error ? error.message : `${PLATFORM_NAMES[platform]} 게시에 실패했습니다.`,
      });
    }
  }
  return results;
}
