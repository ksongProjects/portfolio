/** The game server lives on another address, which the site knows. */
let serverUrl = null;
export async function findServer() {
  if (serverUrl) return serverUrl;
  const res = await fetch('/api/mini-games', { signal: AbortSignal.timeout(8000) });
  const { url } = await res.json();
  if (url) serverUrl = `${url.replace(/^http/, 'ws')}/ws`;
  return serverUrl;
}
