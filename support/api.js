/**
 * The API client for setup and cleanup (UI-Test-Design.md §5.3). It calls API_URL directly, never
 * through the UI's /api proxy, so nginx's rate limits don't apply. Words follow the API: track,
 * follow (the UI says song, favorite).
 */
const { env, assertDevUrl } = require('./env');

class ApiError extends Error {
  constructor(method, path, status, body) {
    const code = body?.error?.code ? ` ${body.error.code}` : '';
    super(`${method} ${path} → ${status}${code}: ${body?.error?.message ?? JSON.stringify(body)}`);
    this.status = status;
    this.code = body?.error?.code;
    this.body = body;
  }
}

/**
 * One request. `expect` lists the statuses that count as success (default: any 2xx). Returns
 * `{ status, body, etag }`.
 */
async function request(method, path, { token, body, headers = {}, query, expect } = {}) {
  const url = new URL(`${env.API_URL}${path}`);
  assertDevUrl('API_URL', url.toString());
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value != null) url.searchParams.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const response = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  const ok = expect ? [].concat(expect).includes(response.status) : response.ok;
  if (!ok) throw new ApiError(method, path, response.status, parsed);
  return { status: response.status, body: parsed, etag: response.headers.get('etag') };
}

const get = (path, options) => request('GET', path, options).then((r) => r.body);

module.exports = { request, get, ApiError };
