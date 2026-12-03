/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

import type { CentiaHttpClient } from '../http/client';
import type { LocationResponse } from '../provisioning/types';

/** A stored key/value entry. */
export interface KeyvalueEntry<T = unknown> {
  id: number;
  key: string;
  /** The stored JSON value, returned decoded. */
  value: T;
  /** Screen name of the owning user; null for legacy keys created without an owner. */
  owner: string | null;
  /** When true the key is readable by any user in the database. */
  public: boolean;
}

/** Body for creating a key. `owner` is always set server-side from the JWT and cannot be sent. */
export interface CreateKeyvalueRequest<T = unknown> {
  value: T;
  public?: boolean;
}

/** Partial update of a key's value and/or public flag. */
export interface PatchKeyvalueRequest<T = unknown> {
  value?: T;
  public?: boolean;
}

/** Result of a paths-projected GET: only the requested sub-trees, keyed by each path string. */
export interface KeyvalueProjection {
  value: Record<string, unknown>;
}

/**
 * Client for the key/value store (`/api/v4/keyvalue`).
 *
 * Keys are globally unique. Super users have full CRUD on all keys; sub-users
 * can read their own keys plus all public keys, and can only modify their own.
 *
 * ```ts
 * const kv = new Keyvalue(createCentiaClient({ baseUrl, auth }));
 * await kv.postKeyvalue('settings', { value: { theme: 'dark' } });
 * const entry = await kv.getKeyvalue('settings');
 * ```
 */
/** Options for listing keys. */
export interface ListKeyvalueOptions {
  /**
   * Only keys that start with this text, e.g. `state_snapshot_`. Plain text,
   * not a pattern. Needs a server that has the parameter.
   */
  prefix?: string;
}

export class Keyvalue {
  constructor(private readonly client: CentiaHttpClient) {}

  async getKeyvalue(): Promise<KeyvalueEntry[]>;
  async getKeyvalue<T = unknown>(key: string): Promise<KeyvalueEntry<T>>;
  async getKeyvalue(key: string, paths: string | string[]): Promise<KeyvalueProjection>;
  /** List the keys that start with `options.prefix`. */
  async getKeyvalue(options: ListKeyvalueOptions): Promise<KeyvalueEntry[]>;
  async getKeyvalue<T = unknown>(
    key?: string | ListKeyvalueOptions,
    paths?: string | string[],
  ): Promise<KeyvalueEntry<T> | KeyvalueEntry[] | KeyvalueProjection> {
    if (key != null && typeof key === 'object') {
      return this.client.request({
        path: 'api/v4/keyvalue',
        method: 'GET',
        query: key.prefix ? { prefix: key.prefix } : undefined,
      });
    }
    const path = key != null
      ? `api/v4/keyvalue/${encodeURIComponent(key)}`
      : 'api/v4/keyvalue';
    const pathsParam = Array.isArray(paths) ? paths.join(',') : paths;
    return this.client.request({
      path,
      method: 'GET',
      query: pathsParam ? { paths: pathsParam } : undefined,
    });
  }

  /**
   * Get one key without a token; the database is in the path and no
   * credentials are sent. Only public keys answer (and keys without an owner):
   * a private or unknown key is `404 KEY_NOT_FOUND`. There is no token-less
   * list and no token-less writing.
   */
  async getKeyvaluePublic<T = unknown>(database: string, key: string): Promise<KeyvalueEntry<T>>;
  /** As above, projecting only the named JSON sub-trees of the value. */
  async getKeyvaluePublic(database: string, key: string, paths: string | string[]): Promise<KeyvalueProjection>;
  async getKeyvaluePublic<T = unknown>(
    database: string,
    key: string,
    paths?: string | string[],
  ): Promise<KeyvalueEntry<T> | KeyvalueProjection> {
    const pathsParam = Array.isArray(paths) ? paths.join(',') : paths;
    return this.client.request({
      path: `api/v4/keyvalue/database/${encodeURIComponent(database)}/${encodeURIComponent(key)}`,
      method: 'GET',
      query: pathsParam ? { paths: pathsParam } : undefined,
      contentType: null,
      anonymous: true,
    });
  }

  async postKeyvalue<T = unknown>(key: string, body: CreateKeyvalueRequest<T>): Promise<LocationResponse> {
    const res = await this.client.requestFull({
      path: `api/v4/keyvalue/${encodeURIComponent(key)}`,
      method: 'POST',
      body,
      expectedStatus: 201,
    });
    return { location: res.getHeader('Location') ?? '' };
  }

  async patchKeyvalue<T = unknown>(key: string, body: PatchKeyvalueRequest<T>): Promise<LocationResponse> {
    const res = await this.client.requestFull({
      path: `api/v4/keyvalue/${encodeURIComponent(key)}`,
      method: 'PATCH',
      body,
      expectedStatus: 303,
    });
    return { location: res.getHeader('Location') ?? '' };
  }

  async deleteKeyvalue(key: string): Promise<void> {
    await this.client.request({
      path: `api/v4/keyvalue/${encodeURIComponent(key)}`,
      method: 'DELETE',
      expectedStatus: 204,
    });
  }
}
