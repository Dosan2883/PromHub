const STATIC_CACHE = "promhub-static-v1";
const RUNTIME_CACHE = "promhub-runtime-v1";
const APP_SHELL = ["/", "/manifest.webmanifest", "/promhub-icon.svg"];

type ExtendableWorkerEvent = Event & {
  waitUntil(promise: Promise<unknown>): void;
};

type FetchWorkerEvent = ExtendableWorkerEvent & {
  request: Request;
  respondWith(response: Promise<Response> | Response): void;
};

type ServiceWorkerScope = {
  location: Location;
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: string, listener: (event: Event) => void): void;
};

const worker = globalThis as unknown as ServiceWorkerScope;

worker.addEventListener("install", (event) => {
  const installEvent = event as ExtendableWorkerEvent;
  installEvent.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => worker.skipWaiting()),
  );
});

worker.addEventListener("activate", (event) => {
  const activateEvent = event as ExtendableWorkerEvent;
  activateEvent.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("promhub-") && key !== STATIC_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key)),
      ))
      .then(() => worker.clients.claim()),
  );
});

async function navigationResponse(request: Request): Promise<Response> {
  try {
    const response = await fetch(request);
    const cache = await caches.open(RUNTIME_CACHE);
    await cache.put(request, response.clone());
    return response;
  } catch {
    return await caches.match(request)
      || await caches.match("/")
      || new Response("PromHub is offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
  }
}

async function assetResponse(request: Request): Promise<Response> {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(RUNTIME_CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

worker.addEventListener("fetch", (event) => {
  const fetchEvent = event as FetchWorkerEvent;
  const requestUrl = new URL(fetchEvent.request.url);
  if (fetchEvent.request.method !== "GET" || requestUrl.origin !== worker.location.origin) return;
  if (requestUrl.pathname.startsWith("/api/")) return;

  const acceptsHtml = fetchEvent.request.mode === "navigate";
  fetchEvent.respondWith(acceptsHtml ? navigationResponse(fetchEvent.request) : assetResponse(fetchEvent.request));
});
