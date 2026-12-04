import { describe, it, expect, vi } from 'vitest';
import { createCentiaClient } from '../http/client';
import { Views } from '../views/Views';

function mockFetch(status: number, body: unknown, headers?: Record<string, string>): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    status,
    text: async () => (body !== null && body !== undefined ? JSON.stringify(body) : ''),
    headers: { get: (name: string) => headers?.[name.toLowerCase()] ?? null },
  } as unknown as Response);
}

function views(fetchFn: typeof globalThis.fetch) {
  return new Views(createCentiaClient({
    baseUrl: 'https://api.example.com',
    fetch: fetchFn,
    auth: { getAccessToken: async () => 'test-token' },
  }));
}

function lastCall(fetchFn: typeof globalThis.fetch) {
  const calls = (fetchFn as ReturnType<typeof vi.fn>).mock.calls;
  return calls[calls.length - 1] as [string, RequestInit];
}

const base = 'https://api.example.com/api/v4/schemas/my_schema/views';
const refreshes = 'https://api.example.com/api/v4/views/refreshes';
const view = {
  name: 'big_roads', definition: ' SELECT 1 AS a;', materialized: false, populated: null,
  _links: { self: '/api/v4/schemas/my_schema/views/big_roads', table: '/api/v4/schemas/my_schema/tables/big_roads' },
};
const job = { uuid: 'a1', schema: 'my_schema', view: 'big_roads', concurrently: false, status: 'pending' };

describe('Views', () => {
  it('getView lists, gets one, and a name list always returns an array', async () => {
    const all = mockFetch(200, [view]);
    expect(await views(all).getView('my_schema')).toEqual([view]);
    const [url, init] = lastCall(all);
    expect(url).toBe(base);
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer test-token');

    const one = mockFetch(200, view);
    expect(await views(one).getView('my_schema', 'big_roads')).toEqual(view);
    expect(lastCall(one)[0]).toBe(`${base}/big_roads`);
    expect(await views(one).getView('my_schema', ['big_roads'])).toEqual([view]);

    const several = mockFetch(200, [view, view]);
    expect(await views(several).getView('my_schema', ['big_roads', 'other'])).toEqual([view, view]);
    expect(lastCall(several)[0]).toBe(`${base}/big_roads,other`);

    const none = mockFetch(200, []);
    expect(await views(none).getView('my_schema', [])).toEqual([]);
    expect(none).not.toHaveBeenCalled();
  });

  it('postView sends POST 201 with one view or several and returns location', async () => {
    const fetchFn = mockFetch(201, null, { location: '/api/v4/schemas/my_schema/views/big_roads' });
    const body = { name: 'big_roads', definition: 'select 1 as a', materialized: true };
    const result = await views(fetchFn).postView('my_schema', body);
    const [url, init] = lastCall(fetchFn);
    expect(url).toBe(base);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(body);
    expect(result.location).toBe('/api/v4/schemas/my_schema/views/big_roads');

    await views(fetchFn).postView('my_schema', [body, { name: 'other', definition: 'select 2 as b' }]);
    expect(JSON.parse(lastCall(fetchFn)[1].body as string)).toHaveLength(2);
  });

  it('patchView sends PATCH 303 with the definition and returns location', async () => {
    const fetchFn = mockFetch(303, null, { location: '/api/v4/schemas/my_schema/views/big_roads' });
    const result = await views(fetchFn).patchView('my_schema', 'big_roads', { definition: 'select 1 as a, 2 as b' });
    const [url, init] = lastCall(fetchFn);
    expect(url).toBe(`${base}/big_roads`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({ definition: 'select 1 as a, 2 as b' });
    expect(result.location).toBe('/api/v4/schemas/my_schema/views/big_roads');
  });

  it('patchView on a materialized view throws 409', async () => {
    const fetchFn = mockFetch(409, { message: 'Not replaceable', errorCode: 'MATERIALIZED_VIEW_NOT_REPLACEABLE' });
    await expect(views(fetchFn).patchView('my_schema', 'big_roads', { definition: 'select 1' }))
      .rejects.toMatchObject({ status: 409, code: 'MATERIALIZED_VIEW_NOT_REPLACEABLE' });
  });

  it('postViewRefresh queues one refresh (202), and an array always returns an array', async () => {
    const fetchFn = mockFetch(202, job);
    const request = { schema: 'my_schema', view: 'big_roads', concurrently: true };
    expect(await views(fetchFn).postViewRefresh(request)).toEqual(job);
    const [url, init] = lastCall(fetchFn);
    expect(url).toBe(refreshes);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(request);

    expect(await views(fetchFn).postViewRefresh([request])).toEqual([job]);
  });

  it('getViewRefreshes lists with and without filters', async () => {
    const fetchFn = mockFetch(200, [job]);
    expect(await views(fetchFn).getViewRefreshes({ status: 'running', schema: 'my_schema', view: 'big_roads' })).toEqual([job]);
    expect(lastCall(fetchFn)[0]).toBe(`${refreshes}?status=running&schema=my_schema&view=big_roads`);
    await views(fetchFn).getViewRefreshes();
    expect(lastCall(fetchFn)[0]).toBe(refreshes);
  });

  it('getViewRefresh gets one, and a uuid list always returns an array', async () => {
    const one = mockFetch(200, job);
    expect(await views(one).getViewRefresh('a1')).toEqual(job);
    expect(lastCall(one)[0]).toBe(`${refreshes}/a1`);
    expect(await views(one).getViewRefresh(['a1'])).toEqual([job]);

    const several = mockFetch(200, [job, job]);
    expect(await views(several).getViewRefresh(['a1', 'b2'])).toEqual([job, job]);
    expect(lastCall(several)[0]).toBe(`${refreshes}/a1,b2`);
  });

  it('deleteViewRefresh resolves to null on 204 and to the stopping info on 202', async () => {
    const cancelled = mockFetch(204, null);
    expect(await views(cancelled).deleteViewRefresh('a1')).toBeNull();
    const [url, init] = lastCall(cancelled);
    expect(url).toBe(`${refreshes}/a1`);
    expect(init.method).toBe('DELETE');

    const stopping = { success: true, message: 'Stopping', uuid: ['a1', 'b2'], _links: { self: '/api/v4/views/refreshes/a1,b2' } };
    const running = mockFetch(202, stopping);
    expect(await views(running).deleteViewRefresh(['a1', 'b2'])).toEqual(stopping);
    expect(lastCall(running)[0]).toBe(`${refreshes}/a1,b2`);
  });
});
