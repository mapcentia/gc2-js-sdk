/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

import type { CentiaHttpClient } from './http/client';
import type { RequestAbortOptions } from './http/types';

export interface SqlNoTokenRequest {
  q: string;
  /** Returned unchanged in the response. The server generates a UUID when omitted. */
  id?: string;
  /**
   * `json` (default), `geojson`, `csv`, `ccsv`, `ndjson`, `excel` or `ogr/<format>`.
   * Read the non-JSON formats with `postSqlNoTokenRaw()`. `ccsv` and `ndjson` are streamed.
   */
  output_format?: string;
  /** EPSG code of the geometry in the output. Default 4326. Must be a number. */
  srs?: number;
  /**
   * How geometry is written in the `csv` and `excel` formats. Left out, those
   * formats come without the geometry columns.
   */
  geo_format?: 'wkt' | 'geojson';
  /** true when `q` is base64url encoded. */
  base64?: boolean;
  params?: Record<string, unknown>[];
  type_formats?: Record<string, unknown>;
  type_hints?: Record<string, unknown>;
}

export default class SqlNoToken {
  constructor(private readonly client: CentiaHttpClient) {}

  /**
   * Run a statement on the token-less route. Never sends credentials, even when the client has a token.
   * The statement runs anonymously and follows the relation's `authentication` level: `None` can be
   * read and written, `Write` can be read only, and `Read/write` answers `403`.
   */
  async postSqlNoToken(database: string, body: SqlNoTokenRequest, options?: RequestAbortOptions): Promise<unknown> {
    return this.client.request({
      path: `api/v4/sql/database/${encodeURIComponent(database)}`,
      method: 'POST',
      body,
      anonymous: true,
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
    });
  }

  /**
   * As `postSqlNoToken`, but returns the raw Response without reading its
   * body: read `ndjson` line by line from `response.body` as it arrives, or a
   * `csv`, `excel` or `ogr/...` answer with `response.blob()`. Throws
   * `CentiaApiError` on a status other than 200. `options.signal` also cancels
   * the reading of the body; `options.timeoutMs` covers the time until the
   * response starts.
   */
  async postSqlNoTokenRaw(database: string, body: SqlNoTokenRequest, options?: RequestAbortOptions): Promise<Response> {
    return this.client.requestRaw({
      path: `api/v4/sql/database/${encodeURIComponent(database)}`,
      method: 'POST',
      body,
      anonymous: true,
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
    });
  }
}
