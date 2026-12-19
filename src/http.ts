/** Small fetch wrapper with timeouts, retries and useful errors. */

export class HttpError extends Error {
  readonly status: number;
  readonly url: string;
  readonly rateLimitReset: number | null;

  constructor(status: number, message: string, url: string, rateLimitReset: number | null = null) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.url = url;
    this.rateLimitReset = rateLimitReset;
  }
}

export interface RequestOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(response: Response): number | null {
  const value = response.headers.get("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
}

/**
 * GET a URL and parse JSON.
 * Retries on 429 and 5xx responses. Throws HttpError on other failures.
 */
export async function fetchJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { headers = {}, timeoutMs = 15_000, retries = 2 } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          accept: "application/json",
          "user-agent": "claude-oss-check (https://github.com/Hossainasdev/claude-oss-check)",
          ...headers,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      throw new HttpError(0, `Network error for ${url}: ${String(error)}`, url);
    }

    if (response.ok) {
      return (await response.json()) as T;
    }

    const rateLimitRemaining = response.headers.get("x-ratelimit-remaining");
    const rateLimitResetHeader = response.headers.get("x-ratelimit-reset");
    const resetSeconds = rateLimitResetHeader ? Number(rateLimitResetHeader) * 1000 : null;
    const body = await response.text().catch(() => "");
    const isRateLimited =
      response.status === 429 ||
      (response.status === 403 && (rateLimitRemaining === "0" || /rate limit/i.test(body)));

    if ((isRateLimited || response.status >= 500) && attempt < retries) {
      const waitMs = retryAfterMs(response) ?? (isRateLimited ? 5_000 : 750) * (attempt + 1);
      await sleep(waitMs);
      continue;
    }

    if (isRateLimited) {
      const resetText = resetSeconds ? new Date(resetSeconds).toISOString() : "unknown";
      throw new HttpError(
        response.status,
        `Rate limit hit for ${url}. Reset at ${resetText}. Add --token or set GITHUB_TOKEN to raise limits.`,
        url,
        resetSeconds,
      );
    }

    throw new HttpError(
      response.status,
      `HTTP ${response.status} for ${url}: ${body.slice(0, 200) || response.statusText}`,
      url,
      resetSeconds,
    );
  }

  throw new HttpError(0, `Request failed for ${url}: ${String(lastError)}`, url);
}

/** GET a URL and return null on 404. Other errors throw. */
export async function fetchJsonOrNull<T>(url: string, options: RequestOptions = {}): Promise<T | null> {
  try {
    return await fetchJson<T>(url, options);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
}
