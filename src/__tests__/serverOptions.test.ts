import { describe, it, expect, vi } from 'vitest';
import { createCentiaClient } from '../http/client';
import { ServerOptions } from '../options/ServerOptions';

function mockFetch(status: number, body: unknown): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    status,
    text: async () => JSON.stringify(body),
    headers: { get: () => null },
  } as unknown as Response);
}

const options = {
  base_layers: [{ id: 'osm', name: 'OSM' }, { id: 'public.countries', name: 'country', db: 'mydb' }],
  map_attribution: 'Powered by <a href="https://example.com">Example</a>',
  sub_domains_for_tiles: null,
  open_id: null,
  client_keys: { bing: null, google: 'key', digital_globe: null, here: { app_id: 'id', app_code: 'code' } },
  host: 'https://gc2.example.com',
};

describe('ServerOptions', () => {
  it('getOptions reads /api/v4/options without credentials', async () => {
    const fetchFn = mockFetch(200, options);
    const getAccessToken = vi.fn(async () => 'test-token');
    const http = createCentiaClient({ baseUrl: 'https://api.example.com', fetch: fetchFn, auth: { getAccessToken } });

    const result = await new ServerOptions(http).getOptions();

    const [url, init] = (fetchFn as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v4/options');
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>)['Authorization']).toBeUndefined();
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(result).toEqual(options);
    expect(result.base_layers[1].db).toBe('mydb');
    expect(result.host).toBe('https://gc2.example.com');
  });

  it('getOptions throws CentiaApiError on an error answer', async () => {
    const fetchFn = mockFetch(500, { message: 'Boom', errorCode: 'INTERNAL_ERROR' });
    const http = createCentiaClient({ baseUrl: 'https://api.example.com', fetch: fetchFn });
    await expect(new ServerOptions(http).getOptions()).rejects.toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
  });
});
