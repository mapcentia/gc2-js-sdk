/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

import type { CentiaHttpClient } from '../http/client';

/** A base layer configured on the server. Has at least `id` and `name`; an entry may carry more (e.g. `db`, `host`, `abstract`). */
export interface OptionsBaseLayer {
  id: string;
  name: string;
  [key: string]: unknown;
}

/** How a client signs users in with OpenID Connect. Never holds a client secret. */
export interface OptionsOpenId {
  client_id: string | null;
  host: string | null;
  auth_uri: string | null;
  token_uri: string | null;
  logout_uri: string | null;
  metadata_uri: string | null;
  scope: string | null;
  /** Redirect URI per client application. */
  redirect_uris: Record<string, string> | null;
}

/**
 * Third-party keys the browser itself sends to the provider. They are public
 * by nature: restrict them at the provider (referrer, quota).
 */
export interface OptionsClientKeys {
  bing: string | null;
  google: string | null;
  digital_globe: string | null;
  here: { app_id: string | null; app_code: string | null } | null;
}

/** Server settings for map clients. All five keys are always present. */
export interface ServerOptionsResponse {
  /** The base layers configured on the server, in the order they are offered. */
  base_layers: OptionsBaseLayer[];
  /** Attribution to show in the map. May contain HTML. */
  map_attribution: string | null;
  /** Sub-domains tiles may be fetched from in parallel. */
  sub_domains_for_tiles: string[] | null;
  /** null when OpenID Connect is not configured. */
  open_id: OptionsOpenId | null;
  client_keys: OptionsClientKeys;
}

/**
 * Client for the server settings a map client needs before anyone has signed
 * in (`/api/v4/options`). Replaces the script `/api/v1/baselayerjs`.
 *
 * ```ts
 * const options = await new ServerOptions(createCentiaClient({ baseUrl })).getOptions();
 * ```
 */
export class ServerOptions {
  constructor(private readonly client: CentiaHttpClient) {}

  /**
   * Get the server settings. No token needed, and none is sent. The server
   * lets a browser reuse the answer for 5 minutes.
   */
  async getOptions(): Promise<ServerOptionsResponse> {
    return this.client.request<ServerOptionsResponse>({
      path: 'api/v4/options',
      method: 'GET',
      contentType: null,
      anonymous: true,
    });
  }
}
