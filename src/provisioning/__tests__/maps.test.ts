import { describe, it, expect, vi } from 'vitest';
import { createCentiaAdminClient } from '../../admin';

function mockFetch(status: number, body: unknown, headers?: Record<string, string>): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    status,
    text: async () => (body !== null && body !== undefined ? JSON.stringify(body) : ''),
    headers: {
      get: (name: string) => headers?.[name.toLowerCase()] ?? null,
    },
  } as unknown as Response);
}

function createClient(fetchFn: typeof globalThis.fetch) {
  return createCentiaAdminClient({
    baseUrl: 'https://api.example.com',
    fetch: fetchFn,
    auth: { getAccessToken: async () => 'test-token' },
  });
}

function lastCall(fetchFn: typeof globalThis.fetch) {
  const calls = (fetchFn as ReturnType<typeof vi.fn>).mock.calls;
  return calls[calls.length - 1] as [string, RequestInit];
}

describe('Maps', () => {
  it('getMap sends GET to the schema map endpoint', async () => {
    const config = { center: [1386651.0, 7503372.0], zoom: 12, extent: null };
    const fetchFn = mockFetch(200, config);
    const client = createClient(fetchFn);

    const result = await client.provisioning.maps.getMap('my_schema');

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/map/schema/my_schema');
    expect(init.method).toBe('GET');
    expect(result).toEqual(config);
  });

  it('getMapPublic sends GET to the database map endpoint without credentials', async () => {
    const config = { center: [11.96, 56.09], zoom: 5.8, extent: [4.7, 53.6, 19.2, 58.4] };
    const fetchFn = mockFetch(200, config);
    const client = createClient(fetchFn);

    const result = await client.provisioning.maps.getMapPublic('my_database', 'my_schema');

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/map/database/my_database/schema/my_schema');
    expect(init.method).toBe('GET');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBeUndefined();
    expect(headers['Content-Type']).toBeUndefined();
    expect(result).toEqual(config);
  });

  it('getMapPublic encodes database and schema', async () => {
    const fetchFn = mockFetch(200, { center: null, zoom: null, extent: null });
    const client = createClient(fetchFn);

    const result = await client.provisioning.maps.getMapPublic('my db', 'my/schema');

    expect(lastCall(fetchFn)[0]).toBe('https://api.example.com/api/v4/map/database/my%20db/schema/my%2Fschema');
    expect(result).toEqual({ center: null, zoom: null, extent: null });
  });

  it('getMapPublic throws CentiaApiError on an error answer', async () => {
    const fetchFn = mockFetch(404, { success: false, message: 'Database not found', code: 404, errorCode: 'DATABASE_NOT_FOUND' });
    const client = createClient(fetchFn);

    await expect(client.provisioning.maps.getMapPublic('nope', 'my_schema'))
      .rejects.toMatchObject({ status: 404, code: 'DATABASE_NOT_FOUND' });
  });

  it('patchMap sends PATCH 303 with partial body and returns location', async () => {
    const fetchFn = mockFetch(303, null, { location: '/api/v4/map/schema/my_schema' });
    const client = createClient(fetchFn);

    const result = await client.provisioning.maps.patchMap('my_schema', {
      center: [1386651.0, 7503372.0],
      zoom: 12,
    });

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/map/schema/my_schema');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({
      center: [1386651.0, 7503372.0],
      zoom: 12,
    });
    expect(result.location).toBe('/api/v4/map/schema/my_schema');
  });

  it('patchMap allows clearing values with null', async () => {
    const fetchFn = mockFetch(303, null, { location: '/api/v4/map/schema/my_schema' });
    const client = createClient(fetchFn);

    await client.provisioning.maps.patchMap('my_schema', { extent: null });

    const [, init] = lastCall(fetchFn);
    expect(JSON.parse(init.body as string)).toEqual({ extent: null });
  });

  it('patchMap sends extent_restrict and zoom_restrict only when passed', async () => {
    const fetchFn = mockFetch(303, null, { location: '/api/v4/map/schema/my_schema' });
    const client = createClient(fetchFn);

    await client.provisioning.maps.patchMap('my_schema', { extent_restrict: [8, 54.5, 15.5, 57.5], zoom_restrict: 6 });
    expect(JSON.parse(lastCall(fetchFn)[1].body as string)).toEqual({
      extent_restrict: [8, 54.5, 15.5, 57.5],
      zoom_restrict: 6,
    });

    await client.provisioning.maps.patchMap('my_schema', { zoom: 7 });
    expect(JSON.parse(lastCall(fetchFn)[1].body as string)).toEqual({ zoom: 7 });
  });
});
