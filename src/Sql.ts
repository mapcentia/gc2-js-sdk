/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 *
 */

import type { CentiaHttpClient } from "./http/client";
import type { RequestAbortOptions } from "./http/types";
import { getLegacyClient } from "./http/legacy";
import {SqlRequest, SqlResponse, DataRow, TypedSqlRequest} from "./types/pgTypes";

export default class Sql {
    private client: CentiaHttpClient;

    constructor(client?: CentiaHttpClient) {
        this.client = client ?? getLegacyClient();
    }

    // Overload for typed request: preserves row typing
    async exec<R extends DataRow>(request: TypedSqlRequest<R>, options?: RequestAbortOptions): Promise<SqlResponse<R>>;
    // Fallback overload: plain SqlRequest returns generic DataRow
    async exec(request: SqlRequest, options?: RequestAbortOptions): Promise<SqlResponse<DataRow>>;
    // Implementation
    async exec(request: SqlRequest, options?: RequestAbortOptions): Promise<SqlResponse<any>> {
        return this.client.request({
            path: 'api/v4/sql',
            method: 'POST',
            body: request,
            signal: options?.signal,
            timeoutMs: options?.timeoutMs,
        });
    }

    /**
     * Run the statement and return the raw Response without reading its body:
     * read `ndjson` line by line from `response.body` as it arrives, or a
     * `csv`, `excel` or `ogr/...` answer with `response.blob()`. Throws
     * `CentiaApiError` on a status other than 200. `options.signal` also
     * cancels the reading of the body; `options.timeoutMs` covers the time
     * until the response starts.
     */
    async execRaw(request: SqlRequest, options?: RequestAbortOptions): Promise<Response> {
        return this.client.requestRaw({
            path: 'api/v4/sql',
            method: 'POST',
            body: request,
            signal: options?.signal,
            timeoutMs: options?.timeoutMs,
        });
    }
}
