/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

import type { CentiaHttpClient } from '../http/client';
import type { GeoJsonGeometry } from '../features/Features';

/**
 * OpenSearch URI-search parameters. The query string is passed to OpenSearch
 * `_search` unaltered, so any `_search` URI parameter works; the common ones
 * are typed. `undefined` values are dropped.
 */
export interface SearchParams {
  /** Lucene query string. Attribute fields are addressed as `properties.<column>`. */
  q?: string;
  /** Max number of hits to return. Defaults to 10. */
  size?: number;
  /** Offset of the first hit (paging). Defaults to 0. */
  from?: number;
  /** Comma-separated `<field>:<asc|desc>` pairs, e.g. `properties.name.keyword:asc`. */
  sort?: string;
  /** Comma-separated list of `_source` fields to return, or `false` to omit `_source`. */
  _source?: string | false;
  /** Default operator for `q`. Defaults to OR. */
  default_operator?: 'AND' | 'OR';
  /** Default field for `q` when no field prefix is given. */
  df?: string;
  [param: string]: string | number | boolean | undefined;
}

/**
 * An OpenSearch query DSL body. Passed to OpenSearch `_search` unaltered, so
 * any `_search` body is accepted; the common members are typed.
 */
export interface SearchQuery {
  /** OpenSearch query DSL. Attribute fields are addressed as `properties.<column>`. */
  query?: Record<string, unknown>;
  /** Max number of hits to return. Defaults to 10. */
  size?: number;
  /** Offset of the first hit (paging). Defaults to 0. */
  from?: number;
  /** Sort clauses, e.g. `[{ 'properties.name.keyword': 'asc' }]`. */
  sort?: unknown[];
  /** Restrict the returned `_source` fields, or `false` to omit `_source`. */
  _source?: boolean | string[];
  /** OpenSearch aggregations. */
  aggs?: Record<string, unknown>;
  /** OpenSearch highlighting. */
  highlight?: Record<string, unknown>;
  [member: string]: unknown;
}

/** The indexed document: GeoJSON-like, with the row's columns in `properties`. */
export interface SearchSource<P = Record<string, unknown>> {
  properties: P;
  geometry?: GeoJsonGeometry | null;
  [key: string]: unknown;
}

/** One matching document. `_source` is absent when the query sets `_source: false`. */
export interface SearchHit<S = SearchSource> {
  /** OpenSearch index name: `<database>_<schema>_<table>`. */
  _index: string;
  /** The row's primary-key value. */
  _id: string;
  /** Null when the query sorts on something other than the score. */
  _score: number | null;
  _source: S;
  [key: string]: unknown;
}

/** The OpenSearch `_search` response, returned unaltered. */
export interface SearchResult<S = SearchSource> {
  /** Search time in milliseconds. */
  took: number;
  timed_out: boolean;
  _shards?: Record<string, unknown>;
  hits: {
    total: { value: number; relation: string };
    max_score: number | null;
    hits: SearchHit<S>[];
  };
  /** Present when the query has `aggs`. */
  aggregations?: Record<string, unknown>;
  [key: string]: unknown;
}

/** Result of (re)building a search index. */
export interface SearchIndexBuildResult {
  /** OpenSearch index name: `<database>_<schema>_<table>`. */
  index: string;
  /** Indexing summary, e.g. "Indexed 42 documents". */
  message: string | null;
  /** True if OpenSearch reported errors for some documents. */
  errors: boolean;
  /** Per-document bulk indexing errors. */
  errors_in?: Record<string, unknown>[];
}

export type SearchJobStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled';

/** The relation to build the search index of. It must have a primary key (a view: a `gid` column). */
export interface SearchJobRequest {
  schema: string;
  table: string;
}

/** A queued build of a relation's search index. */
export interface SearchJob {
  /** Server-generated. */
  uuid: string;
  schema: string;
  table: string;
  /** The index name clients search: `<database>_<schema>_<table>`. */
  index: string;
  status: SearchJobStatus;
  /** Computed: running, but no heartbeat for 10 minutes, so the worker is gone. */
  stale: boolean;
  /** Rows sent to the index so far; the total once the job has succeeded. */
  indexed: number;
  /** True if OpenSearch rejected some documents. */
  errors: boolean;
  /** The rejected documents, at most 100. */
  errors_in: Record<string, unknown>[];
  /** Why the job failed. */
  error: string | null;
  username: string | null;
  /** The node that claimed the job. */
  host: string | null;
  created: string;
  started: string | null;
  finished: string | null;
  heartbeat: string | null;
  cancel_requested: string | null;
  _links: { self: string };
}

/** Filters for getSearchJobs. */
export interface GetSearchJobsOptions {
  status?: SearchJobStatus;
  schema?: string;
  table?: string;
}

/** 202 from deleteSearchJob: at least one job was running and its worker will finish the cancel. */
export interface SearchJobStopping {
  success: boolean;
  message: string;
  uuid: string[];
  /** The stopping job(s), for polling until the worker has acted. */
  _links: { self: string };
}

/** Result of dropping a search index. */
export interface SearchIndexDropResult {
  /** OpenSearch index name. */
  index: string;
  dropped: boolean;
}

/** Per-database OpenSearch analysis settings, used as `settings.analysis` when a search index is built. */
export interface SearchSettings {
  /**
   * An OpenSearch index `settings.analysis` block (`analyzer`, `tokenizer`,
   * `filter`, `char_filter`, `normalizer`). Replaces the default block wholesale.
   */
  analysis: Record<string, unknown>;
}

function searchPath(schema: string, table: string): string {
  return `api/v4/schemas/${encodeURIComponent(schema)}/tables/${encodeURIComponent(table)}/search`;
}

const JOBS = 'api/v4/search/jobs';

function uuidsPath(uuid: string | string[]): string {
  return (Array.isArray(uuid) ? uuid : [uuid]).map(encodeURIComponent).join(',');
}

function publicSearchPath(database: string, schema: string, table: string): string {
  return `api/v4/search/database/${encodeURIComponent(database)}/schemas/${encodeURIComponent(schema)}/tables/${encodeURIComponent(table)}`;
}

function toQuery(params?: SearchParams): Record<string, string> | undefined {
  const query: Record<string, string> = {};
  for (const key of Object.keys(params ?? {})) {
    const value = params![key];
    if (value !== undefined) query[key] = String(value);
  }
  return Object.keys(query).length > 0 ? query : undefined;
}

/**
 * Client for the Search API: full-text search in a relation's OpenSearch
 * index (`/api/v4/schemas/{schema}/tables/{table}/search`) and the
 * per-database analysis settings (`/api/v4/search/settings`).
 *
 * Searching is open to sub-users with read access to the relation; building
 * and dropping indexes and the settings are for the database owner only.
 *
 * ```ts
 * const search = new Search(createCentiaClient({ baseUrl, auth }));
 * await search.buildSearchIndex('my_schema', 'my_table');
 * const res = await search.searchPost('my_schema', 'my_table', { query: { match: { 'properties.name': 'Findme' } } });
 * ```
 */
export class Search {
  constructor(private readonly client: CentiaHttpClient) {}

  /**
   * Search the relation's index with OpenSearch URI-search parameters, e.g.
   * `{ q: 'properties.name:Findme', size: 20 }`. Without parameters every
   * document matches. Use `searchPost` for a query DSL body.
   * Throws `CentiaApiError`: 400 `SEARCH_ERROR` (invalid query), 403 `INSUFFICIENT_PRIVILEGES` (no read
   * access) or `GEOFENCE_RULES_APPLY` (a deny/limit rule applies to the sub-user), 404 `INDEX_NOT_FOUND`
   * (unknown relation, or no index built).
   */
  async search<S = SearchSource>(schema: string, table: string, params?: SearchParams): Promise<SearchResult<S>> {
    return this.client.request({
      path: searchPath(schema, table),
      method: 'GET',
      query: toQuery(params),
    });
  }

  /**
   * Search the relation's index with an OpenSearch query DSL body.
   * Throws `CentiaApiError`: 400 `SEARCH_ERROR` (invalid query), 403 `INSUFFICIENT_PRIVILEGES` (no read
   * access) or `GEOFENCE_RULES_APPLY` (a deny/limit rule applies to the sub-user), 404 `INDEX_NOT_FOUND`
   * (unknown relation, or no index built).
   */
  async searchPost<S = SearchSource>(schema: string, table: string, body: SearchQuery): Promise<SearchResult<S>> {
    return this.client.request({
      path: searchPath(schema, table),
      method: 'POST',
      body,
    });
  }

  /**
   * As `search`, without a token: the database is in the path and no
   * credentials are sent. The documented parameters are `q`, `size`, `from`,
   * `sort` and `_source`.
   * Throws `CentiaApiError`: 400 `SEARCH_ERROR`, 403 `AUTHENTICATION_REQUIRED` (reading the relation
   * needs credentials) or `GEOFENCE_RULES_APPLY` (a deny/limit rule for everyone applies), 404
   * `DATABASE_NOT_FOUND`, `TABLE_NOT_FOUND` or `INDEX_NOT_FOUND`.
   */
  async searchPublic<S = SearchSource>(
    database: string,
    schema: string,
    table: string,
    params?: SearchParams,
  ): Promise<SearchResult<S>> {
    return this.client.request({
      path: publicSearchPath(database, schema, table),
      method: 'GET',
      query: toQuery(params),
      contentType: null,
      anonymous: true,
    });
  }

  /**
   * As `searchPost`, without a token: the database is in the path and no
   * credentials are sent. Errors as for `searchPublic`.
   */
  async searchPostPublic<S = SearchSource>(
    database: string,
    schema: string,
    table: string,
    body: SearchQuery,
  ): Promise<SearchResult<S>> {
    return this.client.request({
      path: publicSearchPath(database, schema, table),
      method: 'POST',
      body,
      anonymous: true,
    });
  }

  /**
   * (Re)build the index from the table/view: drops any existing index,
   * creates it with the database's analysis settings and a mapping derived
   * from the columns, bulk indexes all rows and refreshes the index, so it is
   * searchable immediately. The relation must have a primary key. Check
   * `errors` on the result — some documents can fail while the build succeeds.
   * The call is synchronous: for a large relation queue a job with
   * `postSearchJob` instead.
   * Throws `CentiaApiError`: 400 `INDEX_BUILD_ERROR` (no primary key, or
   * OpenSearch rejected the index), 403 `NOT_OWNER`, 404 (unknown relation),
   * 409 `JOB_ACTIVE` (a job for the relation is queued or running).
   */
  async buildSearchIndex(schema: string, table: string): Promise<SearchIndexBuildResult> {
    return this.client.request({
      path: searchPath(schema, table),
      method: 'PUT',
    });
  }

  /**
   * Drop the relation's index. The table itself is not touched.
   * Throws `CentiaApiError`: 403 `NOT_OWNER`, 404 `INDEX_DROP_ERROR`
   * (unknown relation or index).
   */
  async dropSearchIndex(schema: string, table: string): Promise<SearchIndexDropResult> {
    return this.client.request({
      path: searchPath(schema, table),
      method: 'DELETE',
    });
  }

  /**
   * Get the per-database analysis block (the default when none is set).
   * Throws `CentiaApiError`: 403 `NOT_OWNER`.
   */
  async getSearchSettings(): Promise<SearchSettings> {
    return this.client.request({
      path: 'api/v4/search/settings',
      method: 'GET',
    });
  }

  /**
   * Set the per-database analysis block; resolves to the stored block. It
   * applies to indexes built after this call — rebuild existing indexes with
   * `buildSearchIndex` to pick it up.
   * Throws `CentiaApiError`: 400 `INVALID_DATA` (no `analysis` object),
   * 403 `NOT_OWNER`.
   */
  async putSearchSettings(settings: SearchSettings): Promise<SearchSettings> {
    return this.client.request({
      path: 'api/v4/search/settings',
      method: 'PUT',
      body: settings,
    });
  }

  // ----- Search index jobs: queued builds, for the database owner only
  // (403 SUPER_USER_ONLY). The existing index answers searches while a job runs.

  /**
   * Queue a build of one relation's search index, or of several (an array
   * returns an array). Poll `getSearchJob` until `status` is succeeded or failed.
   * Throws `CentiaApiError`: 400 `INVALID_REQUEST` or `INDEX_BUILD_ERROR` (no
   * primary key), 404 `TABLE_NOT_FOUND`, 409 `JOB_ACTIVE` (the relation
   * already has a pending or running job).
   */
  async postSearchJob(body: SearchJobRequest): Promise<SearchJob>;
  async postSearchJob(body: SearchJobRequest[]): Promise<SearchJob[]>;
  async postSearchJob(body: SearchJobRequest | SearchJobRequest[]): Promise<SearchJob | SearchJob[]> {
    const result = await this.client.request<SearchJob | SearchJob[]>({
      path: JOBS,
      method: 'POST',
      body,
      expectedStatus: 202,
    });
    return Array.isArray(body) && !Array.isArray(result) ? [result] : result;
  }

  /** The search index jobs of the database, newest first. */
  async getSearchJobs(options?: GetSearchJobsOptions): Promise<SearchJob[]> {
    const query: Record<string, string> = {};
    if (options?.status !== undefined) query.status = options.status;
    if (options?.schema !== undefined) query.schema = options.schema;
    if (options?.table !== undefined) query.table = options.table;
    return this.client.request({
      path: JOBS,
      method: 'GET',
      query: Object.keys(query).length > 0 ? query : undefined,
    });
  }

  /**
   * One search index job, or several (an array returns an array).
   * Throws `CentiaApiError`: 400 `INVALID_REQUEST` (malformed uuid), 404 `JOB_NOT_FOUND`.
   */
  async getSearchJob(uuid: string): Promise<SearchJob>;
  async getSearchJob(uuids: string[]): Promise<SearchJob[]>;
  async getSearchJob(uuid: string | string[]): Promise<SearchJob | SearchJob[]> {
    if (Array.isArray(uuid) && uuid.length === 0) return [];
    const result = await this.client.request<SearchJob | SearchJob[]>({
      path: `${JOBS}/${uuidsPath(uuid)}`,
      method: 'GET',
    });
    return Array.isArray(uuid) && !Array.isArray(result) ? [result] : result;
  }

  /**
   * Ask one or more search index jobs to stop. Resolves to `null` when every
   * job was still pending (cancelled outright) or already finished (204), or
   * to the stopping info when at least one was running and its worker has to
   * act (202). After a 202 the job is not stopped yet — poll `getSearchJob`
   * until its status is cancelled.
   * Throws `CentiaApiError`: 400 `INVALID_REQUEST` (malformed uuid), 404 `JOB_NOT_FOUND`.
   */
  async deleteSearchJob(uuid: string | string[]): Promise<SearchJobStopping | null> {
    return this.client.request({
      path: `${JOBS}/${uuidsPath(uuid)}`,
      method: 'DELETE',
      expectedStatus: [202, 204],
    });
  }
}
