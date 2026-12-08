/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

/** Auth injection callbacks for the HTTP client. */
export interface CentiaAuth {
  /** Returns a Bearer token. Called before each request. */
  getAccessToken?: () => Promise<string | undefined>;
  /**
   * Returns additional headers. Merged after getAccessToken,
   * so it can override Authorization if needed.
   */
  getHeaders?: () => Promise<Record<string, string>>;
}

/** Configuration for createCentiaClient(). */
export interface CentiaClientConfig {
  /**
   * Base URL of the GC2 API (e.g. "https://example.gc2.io"). A function is
   * called for every request, so the host can be set after the client is
   * created; when it returns an empty string the request throws
   * `HostNotSetError` instead of being sent.
   */
  baseUrl: string | (() => string);
  /** Auth injection. If omitted, requests are unauthenticated. */
  auth?: CentiaAuth;
  /** Custom fetch implementation. Defaults to globalThis.fetch. */
  fetch?: typeof globalThis.fetch;
  /** User-Agent header (ignored in browsers). */
  userAgent?: string;
}

/** Cancelling and time-limiting a request. */
export interface RequestAbortOptions {
  /** Aborts the request when signalled; the call rejects with the signal's reason (an `AbortError` by default). */
  signal?: AbortSignal;
  /**
   * Aborts the request after this many milliseconds; the call rejects with a
   * `TimeoutError` DOMException. For a raw request the limit covers the time
   * until the response starts, not the reading of its body.
   */
  timeoutMs?: number;
}

/** Options for a single HTTP request via CentiaHttpClient. */
export interface RequestOptions extends RequestAbortOptions {
  /** URL path relative to baseUrl (e.g. "api/v4/sql"). Leading slash is stripped. */
  path: string;
  /** HTTP method. */
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Request body. Serialized as JSON unless contentType overrides. */
  body?: unknown;
  /** Query parameters appended to the URL. */
  query?: Record<string, string>;
  /** Content-Type header. Defaults to "application/json". Set to null to omit. */
  contentType?: string | null;
  /** Accept header. Defaults to "application/json". */
  accept?: string;
  /** Expected HTTP status code(s). Defaults to 200. Non-match throws CentiaApiError. */
  expectedStatus?: number | number[];
  /** When true, no auth is applied (no token, no auth headers). For token-less public endpoints. */
  anonymous?: boolean;
}

/** Options for a raw request via CentiaHttpClient.requestRaw(). */
export interface RawRequestOptions extends RequestAbortOptions {
  /** URL path relative to baseUrl. Leading slash is stripped. */
  path: string;
  /** HTTP method. */
  method: 'GET' | 'HEAD' | 'POST';
  /** Request body (POST). Serialized as JSON and sent with Content-Type application/json. */
  body?: unknown;
  /** When true, no auth is applied (no token, no auth headers). For token-less public endpoints. */
  anonymous?: boolean;
  /** Query parameters appended to the URL. */
  query?: Record<string, string>;
  /** Accept header. Defaults to the wildcard media type. */
  accept?: string;
  /** Extra request headers, e.g. Range. */
  headers?: Record<string, string>;
  /** Accepted HTTP status codes. Defaults to [200]. Non-match throws CentiaApiError. */
  expectedStatus?: number[];
}

/** Full HTTP response with metadata, returned by CentiaHttpClient.requestFull(). */
export interface FullResponse<T> {
  /** Parsed response body (null for empty responses like 204). */
  body: T;
  /** HTTP status code. */
  status: number;
  /** Get a response header value by name. */
  getHeader(name: string): string | null;
}
