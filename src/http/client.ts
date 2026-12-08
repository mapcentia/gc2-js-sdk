/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

import type { CentiaClientConfig, CentiaAuth, RequestOptions, RawRequestOptions, RequestAbortOptions, FullResponse } from './types';
import { CentiaApiError, HostNotSetError } from './errors';

function expectedStatuses(expected: number | number[] | undefined): number[] {
  if (expected === undefined) return [200];
  return Array.isArray(expected) ? expected : [expected];
}

/**
 * The machine-readable error code of an error body. The v4 API sends it as
 * `errorCode` ("INDEX_NOT_FOUND") next to a numeric `code` that repeats the
 * HTTP status; a string `code` is accepted too.
 */
function errorCodeOf(parsed: any): string | undefined {
  if (typeof parsed?.errorCode === 'string') return parsed.errorCode;
  return typeof parsed?.code === 'string' ? parsed.code : undefined;
}

/**
 * Combine a caller's signal with a timeout. `clearTimer` stops the timeout but
 * keeps the caller's signal linked (for a body that is still being read);
 * `release` drops both.
 */
function abortScope(opts: RequestAbortOptions): { signal?: AbortSignal; clearTimer(): void; release(): void } {
  const { signal, timeoutMs } = opts;
  if (timeoutMs === undefined) {
    return { signal, clearTimer: () => {}, release: () => {} };
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(
    () => controller.abort(new DOMException(`Request timed out after ${timeoutMs} ms`, 'TimeoutError')),
    timeoutMs,
  );
  const clearTimer = () => clearTimeout(timer);
  return {
    signal: controller.signal,
    clearTimer,
    release: () => {
      clearTimer();
      signal?.removeEventListener('abort', onAbort);
    },
  };
}

/**
 * Unified HTTP client for the GC2 API.
 * Works in both Node.js and browser environments.
 */
export class CentiaHttpClient {
  private readonly baseUrlSource: string | (() => string);
  private readonly auth: CentiaAuth;
  private readonly fetchFn: typeof globalThis.fetch;
  private readonly userAgent: string | undefined;

  constructor(config: CentiaClientConfig) {
    this.baseUrlSource = config.baseUrl;
    this.auth = config.auth ?? {};
    this.fetchFn = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.userAgent = config.userAgent;
  }

  /**
   * Base URL of the API, without trailing slash. Read anew on each access
   * when the client was configured with a function; throws `HostNotSetError`
   * when that function returns an empty string.
   */
  get baseUrl(): string {
    const source = this.baseUrlSource;
    if (typeof source === 'string') return source.replace(/\/+$/, '');
    const host = source();
    if (!host) throw new HostNotSetError();
    return host.replace(/\/+$/, '');
  }

  /**
   * Execute an HTTP request against the GC2 API.
   * Returns parsed JSON on success. Throws CentiaApiError on non-expected status.
   */
  async request<T = unknown>(opts: RequestOptions): Promise<T> {
    const result = await this.requestFull<T>(opts);
    return result.body;
  }

  /**
   * Execute an HTTP request and return the full response including headers.
   * Useful for operations that return Location headers (POST 201, PATCH 303).
   */
  async requestFull<T = unknown>(opts: RequestOptions): Promise<FullResponse<T>> {
    const url = this.buildUrl(opts.path, opts.query);
    const headers = await this.buildHeaders(opts);

    const init: RequestInit = {
      method: opts.method,
      headers,
      redirect: 'manual',
    };

    if (opts.body !== undefined && opts.body !== null) {
      const ct = this.resolveContentType(opts.contentType);
      init.body = ct === 'application/json'
        ? JSON.stringify(opts.body)
        : opts.body as BodyInit;
    }

    const scope = abortScope(opts);
    if (scope.signal) init.signal = scope.signal;

    try {
      const response = await this.fetchFn(url, init);

      // In browsers, redirect: 'manual' returns an opaque-redirect response
      // with status 0 and inaccessible headers. Detect this and synthesize
      // the expected result instead of falling through to handleResponse.
      if (response.type === 'opaqueredirect') {
        if (expectedStatuses(opts.expectedStatus).includes(303)) {
          return {
            body: null as T,
            status: 303,
            getHeader: (name: string) => name.toLowerCase() === 'location' ? response.url : null,
          };
        }
      }

      const body = await this.handleResponse<T>(response, opts, url, scope.signal);
      return {
        body,
        status: response.status,
        getHeader: (name: string) => response.headers.get(name),
      };
    } finally {
      scope.release();
    }
  }

  /**
   * Execute a request and return the raw Response without consuming the body,
   * so the caller can read it as a stream, a blob or text. For binary and
   * streamed endpoints: follows redirects (a presigned storage URL — the fetch
   * spec strips Authorization on cross-origin redirects), sends a Content-Type
   * only with a body, and supports extra request headers such as Range.
   * Throws CentiaApiError on a status not in expectedStatus.
   */
  async requestRaw(opts: RawRequestOptions): Promise<Response> {
    const url = this.buildUrl(opts.path, opts.query);
    const headers: Record<string, string> = {
      'Accept': opts.accept ?? '*/*',
    };
    if (!opts.anonymous && this.auth.getAccessToken) {
      const token = await this.auth.getAccessToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }
    if (!opts.anonymous && this.auth.getHeaders) {
      Object.assign(headers, await this.auth.getHeaders());
    }
    if (this.userAgent && typeof navigator === 'undefined') {
      headers['User-Agent'] = this.userAgent;
    }
    const init: RequestInit = { method: opts.method, headers, redirect: 'follow' };
    if (opts.body !== undefined && opts.body !== null) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    Object.assign(headers, opts.headers);

    const scope = abortScope(opts);
    if (scope.signal) init.signal = scope.signal;

    let response: Response;
    try {
      response = await this.fetchFn(url, init);
    } catch (e) {
      scope.release();
      throw e;
    }
    // The response has started: the time limit is met, but the caller's
    // signal must still be able to cancel the body.
    scope.clearTimer();

    const expected = opts.expectedStatus ?? [200];
    if (!expected.includes(response.status)) {
      let bodyText = '';
      try {
        bodyText = await response.text();
      } catch {
        // Body read errors are handled below
      }
      let parsed: any = null;
      if (bodyText) {
        try {
          parsed = JSON.parse(bodyText);
        } catch {
          // Not JSON — keep parsed as null
        }
      }
      throw new CentiaApiError({
        message: (parsed?.message ?? parsed?.error ?? bodyText) || `Unexpected status ${response.status}`,
        status: response.status,
        code: errorCodeOf(parsed),
        details: parsed,
        requestId: response.headers.get('x-request-id') ?? undefined,
        method: opts.method,
        url,
      });
    }
    return response;
  }

  private buildUrl(path: string, query?: Record<string, string>): string {
    const cleanPath = path.replace(/^\/+/, '');
    let url = `${this.baseUrl}/${cleanPath}`;
    if (query) {
      const params = new URLSearchParams(query);
      url += `?${params.toString()}`;
    }
    return url;
  }

  private async buildHeaders(opts: RequestOptions): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      'Accept': opts.accept ?? 'application/json',
    };

    // Auth: getAccessToken sets Bearer token
    if (!opts.anonymous && this.auth.getAccessToken) {
      const token = await this.auth.getAccessToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    // Auth: getHeaders merges (can override Authorization)
    if (!opts.anonymous && this.auth.getHeaders) {
      const authHeaders = await this.auth.getHeaders();
      Object.assign(headers, authHeaders);
    }

    // User-Agent only in non-browser environments
    if (this.userAgent && typeof navigator === 'undefined') {
      headers['User-Agent'] = this.userAgent;
    }

    // Content-Type
    const ct = this.resolveContentType(opts.contentType);
    if (ct) {
      headers['Content-Type'] = ct;
    }

    return headers;
  }

  private resolveContentType(contentType: string | null | undefined): string | null {
    if (contentType === null) return null;
    return contentType ?? 'application/json';
  }

  private async handleResponse<T>(
    response: Response,
    opts: RequestOptions,
    url: string,
    signal?: AbortSignal,
  ): Promise<T> {
    const expected = expectedStatuses(opts.expectedStatus);

    let bodyText = '';
    try {
      bodyText = await response.text();
    } catch (e) {
      // An abort while the body is read must surface as such
      if (signal?.aborted) throw signal.reason ?? e;
      // Other body read errors are handled below
    }

    let parsed: any = null;
    if (bodyText) {
      try {
        parsed = JSON.parse(bodyText);
      } catch {
        // Not JSON — keep parsed as null
      }
    }

    if (!expected.includes(response.status)) {
      const msg = (parsed?.message ?? parsed?.error ?? bodyText)
        || `Unexpected status ${response.status}`;

      throw new CentiaApiError({
        message: msg,
        status: response.status,
        code: errorCodeOf(parsed),
        details: parsed,
        requestId: response.headers.get('x-request-id') ?? undefined,
        method: opts.method,
        url,
      });
    }

    return (parsed ?? (bodyText || null)) as T;
  }
}

/**
 * Create a new GC2 HTTP client.
 *
 * Node.js usage:
 * ```ts
 * const client = createCentiaClient({
 *   baseUrl: 'https://example.gc2.io',
 *   auth: { getAccessToken: async () => process.env.CENTIA_TOKEN },
 * });
 * ```
 *
 * Browser usage:
 * ```ts
 * const client = createCentiaClient({
 *   baseUrl: 'https://example.gc2.io',
 *   auth: { getAccessToken: async () => getStoredToken() },
 * });
 * ```
 */
export function createCentiaClient(config: CentiaClientConfig): CentiaHttpClient {
  return new CentiaHttpClient(config);
}
