// Project Pages only. Retry an empty or stalled home navigation once using
// its other public path. No stored responses or interception of subresources.
const home = new URL(self.registration.scope);
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== home.origin || url.pathname !== home.pathname) return;
  event.respondWith(loadHome(request, url));
});

async function loadHome(request, url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(request, { signal: controller.signal });
    clearTimeout(timer);
    if (response.status !== 200) return response;
    const size = response.headers.get('content-length');
    if (size === null ? (await response.clone().arrayBuffer()).byteLength : Number(size)) {
      return response;
    }
  } catch (error) {
    if (request.signal.aborted) throw error;
  } finally {
    clearTimeout(timer);
  }
  url.pathname += 'index.html';
  return fetch(url, { cache: 'no-store', signal: request.signal });
}
