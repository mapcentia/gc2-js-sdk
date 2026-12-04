/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

import type { CentiaHttpClient } from '../http/client';
import type { LocationResponse } from '../provisioning/types';

/** A view of a schema. */
export interface SchemaView {
  /** View name, without schema. */
  name: string;
  /** The SELECT the view is made of, as PostgreSQL stores it. */
  definition: string;
  /** Whether it is a materialized view. */
  materialized: boolean;
  /**
   * For a materialized view: whether it holds data. False until its first
   * refresh has run. Null for a plain view.
   */
  populated: boolean | null;
  _links: {
    self: string;
    /** The same relation in the Table API: columns, rename, drop. */
    table: string;
  };
}

/** Body for creating a view. */
export interface CreateViewRequest {
  /** Letters, digits and underscore, at most 63 characters, not starting with a digit. */
  name: string;
  /** The SELECT the view is made of. */
  definition: string;
  /**
   * Create a materialized view. Default false. It is created without data and
   * cannot be read until it has been refreshed (`postViewRefresh`).
   */
  materialized?: boolean;
}

/** Body for replacing a view's definition. */
export interface PatchViewRequest {
  /** The new SELECT. It must keep the existing columns (same names, types and order); new columns go at the end. */
  definition: string;
}

export type ViewRefreshStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled';

/** The materialized view to refresh. */
export interface ViewRefreshRequest {
  schema: string;
  /** Name of the materialized view, without schema. */
  view: string;
  /**
   * Refresh without blocking readers. PostgreSQL requires a unique index on
   * the view and that it already holds data, so the first refresh cannot be
   * concurrent. Default false.
   */
  concurrently?: boolean;
}

/** A queued refresh of a materialized view. */
export interface ViewRefresh {
  uuid: string;
  schema: string;
  view: string;
  concurrently: boolean;
  status: ViewRefreshStatus;
  /** A running job that has not been heard from for five minutes. It is failed after ten. */
  stale: boolean;
  /** Why a failed job failed. */
  error: string | null;
  /** Who queued the job. */
  username: string | null;
  /** The node that runs or ran the job. */
  host: string | null;
  created: string;
  started: string | null;
  finished: string | null;
  /** When the run was last heard from. */
  heartbeat: string | null;
  cancel_requested: string | null;
  _links: { self: string; view: string };
}

/** Filters for getViewRefreshes. */
export interface GetViewRefreshesOptions {
  status?: ViewRefreshStatus;
  schema?: string;
  view?: string;
}

/** 202 from deleteViewRefresh: at least one refresh was running and its worker will stop it. */
export interface ViewRefreshStopping {
  success: boolean;
  message: string;
  uuid: string[];
  /** The stopping job(s), for polling until the worker has acted. */
  _links: { self: string };
}

const REFRESHES = 'api/v4/views/refreshes';

function list(names: string | string[]): string {
  return (Array.isArray(names) ? names : [names]).map(encodeURIComponent).join(',');
}

function viewsPath(schema: string, view?: string | string[]): string {
  const base = `api/v4/schemas/${encodeURIComponent(schema)}/views`;
  return view != null ? `${base}/${list(view)}` : base;
}

/**
 * Client for the views of a schema (`/api/v4/schemas/{schema}/views`) and
 * refresh jobs for materialized views (`/api/v4/views/refreshes`). For the
 * database owner only (403 `SUPER_USER_ONLY`). A server without these routes
 * answers 404.
 *
 * Dropping and renaming a view, its columns and its privileges stay with the
 * Table API.
 *
 * ```ts
 * const views = new Views(createCentiaClient({ baseUrl, auth }));
 * await views.postView('my_schema', { name: 'big_roads', definition: 'select * from my_schema.roads where lanes > 2', materialized: true });
 * const job = await views.postViewRefresh({ schema: 'my_schema', view: 'big_roads' });
 * ```
 */
export class Views {
  constructor(private readonly client: CentiaHttpClient) {}

  /** List the views of a schema. */
  async getView(schema: string): Promise<SchemaView[]>;
  /** Get one view. Unknown name: `404 VIEW_NOT_FOUND`. */
  async getView(schema: string, view: string): Promise<SchemaView>;
  /** Get several views. Any unknown name: `404 VIEW_NOT_FOUND`. */
  async getView(schema: string, views: string[]): Promise<SchemaView[]>;
  async getView(schema: string, view?: string | string[]): Promise<SchemaView | SchemaView[]> {
    if (Array.isArray(view) && view.length === 0) return [];
    const result = await this.client.request<SchemaView | SchemaView[]>({
      path: viewsPath(schema, view),
      method: 'GET',
    });
    // The API answers a single object for a one-name list; keep the array contract.
    return Array.isArray(view) && !Array.isArray(result) ? [result] : result;
  }

  /**
   * Create one or more views. Several are created in order in one
   * transaction, so a later view may select from an earlier one.
   * Throws `CentiaApiError`: 400 `INVALID_NAME`, `INVALID_DEFINITION` (with
   * PostgreSQL's message) or `INPUT_VALIDATION_ERROR`, 409 `RELATION_EXISTS`.
   */
  async postView(schema: string, body: CreateViewRequest | CreateViewRequest[]): Promise<LocationResponse> {
    const res = await this.client.requestFull({
      path: viewsPath(schema),
      method: 'POST',
      body,
      expectedStatus: 201,
    });
    return { location: res.getHeader('Location') ?? '' };
  }

  /**
   * Replace the definition of a plain view.
   * Throws `CentiaApiError`: 400 `INVALID_DEFINITION`, 404 `VIEW_NOT_FOUND`,
   * 409 `MATERIALIZED_VIEW_NOT_REPLACEABLE` (drop a materialized view with
   * the Table API and create it again).
   */
  async patchView(schema: string, view: string, body: PatchViewRequest): Promise<LocationResponse> {
    const res = await this.client.requestFull({
      path: viewsPath(schema, view),
      method: 'PATCH',
      body,
      expectedStatus: 303,
    });
    return { location: res.getHeader('Location') ?? '' };
  }

  /**
   * Queue a refresh of one materialized view, or of several (an array
   * returns an array). A refresh can take long, so the call only queues it:
   * poll `getViewRefresh` until `status` is succeeded, failed or cancelled.
   * Throws `CentiaApiError`: 400 `NOT_MATERIALIZED`, `INVALID_REQUEST` or
   * `INPUT_VALIDATION_ERROR`, 404 `VIEW_NOT_FOUND`, 409 `JOB_ACTIVE` (the
   * view already has a pending or running refresh).
   */
  async postViewRefresh(body: ViewRefreshRequest): Promise<ViewRefresh>;
  async postViewRefresh(body: ViewRefreshRequest[]): Promise<ViewRefresh[]>;
  async postViewRefresh(body: ViewRefreshRequest | ViewRefreshRequest[]): Promise<ViewRefresh | ViewRefresh[]> {
    const result = await this.client.request<ViewRefresh | ViewRefresh[]>({
      path: REFRESHES,
      method: 'POST',
      body,
      expectedStatus: 202,
    });
    return Array.isArray(body) && !Array.isArray(result) ? [result] : result;
  }

  /** The refresh jobs of the database, newest first. Unknown status: `400 INVALID_REQUEST`. */
  async getViewRefreshes(options?: GetViewRefreshesOptions): Promise<ViewRefresh[]> {
    const query: Record<string, string> = {};
    if (options?.status !== undefined) query.status = options.status;
    if (options?.schema !== undefined) query.schema = options.schema;
    if (options?.view !== undefined) query.view = options.view;
    return this.client.request({
      path: REFRESHES,
      method: 'GET',
      query: Object.keys(query).length > 0 ? query : undefined,
    });
  }

  /**
   * One refresh job, or several (an array returns an array).
   * Throws `CentiaApiError`: 400 `INVALID_REQUEST` (malformed uuid), 404 `JOB_NOT_FOUND`.
   */
  async getViewRefresh(uuid: string): Promise<ViewRefresh>;
  async getViewRefresh(uuids: string[]): Promise<ViewRefresh[]>;
  async getViewRefresh(uuid: string | string[]): Promise<ViewRefresh | ViewRefresh[]> {
    if (Array.isArray(uuid) && uuid.length === 0) return [];
    const result = await this.client.request<ViewRefresh | ViewRefresh[]>({
      path: `${REFRESHES}/${list(uuid)}`,
      method: 'GET',
    });
    return Array.isArray(uuid) && !Array.isArray(result) ? [result] : result;
  }

  /**
   * Ask one or more refresh jobs to stop. Resolves to `null` when every job
   * was still pending (cancelled outright) or already finished (204), or to
   * the stopping info when at least one was running and its worker has to
   * stop it (202). After a 202 the refresh is not stopped yet — poll
   * `getViewRefresh` until its status is cancelled. The job stays listed.
   * Throws `CentiaApiError`: 400 `INVALID_REQUEST` (malformed uuid), 404 `JOB_NOT_FOUND`.
   */
  async deleteViewRefresh(uuid: string | string[]): Promise<ViewRefreshStopping | null> {
    return this.client.request({
      path: `${REFRESHES}/${list(uuid)}`,
      method: 'DELETE',
      expectedStatus: [202, 204],
    });
  }
}
