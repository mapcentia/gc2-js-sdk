import { describe, it, expect, vi } from 'vitest';
import { CentiaHttpClient } from '../http/client';
import SqlNoToken from '../SqlNoToken';
import Sql from '../Sql';

function mockFetch(status: number, body: unknown): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    status,
    text: async () => (body !== null && body !== undefined ? JSON.stringify(body) : ''),
    headers: {
      get: () => null,
    },
  } as unknown as Response);
}

function lastCall(fetchFn: typeof globalThis.fetch) {
  const calls = (fetchFn as ReturnType<typeof vi.fn>).mock.calls;
  return calls[calls.length - 1] as [string, RequestInit];
}

describe('SqlNoToken', () => {
  it('postSqlNoToken sends POST to database path', async () => {
    const sqlResult = [{ id: 1 }];
    const fetchFn = mockFetch(200, sqlResult);
    const http = new CentiaHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchFn,
    });
    const sqlNoToken = new SqlNoToken(http);

    const result = await sqlNoToken.postSqlNoToken('mydb', {
      q: 'SELECT 1 AS id',
    });

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/sql/database/mydb');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      q: 'SELECT 1 AS id',
    });
    expect(result).toEqual(sqlResult);
  });
});

describe('SQL: credentials, abort, timeout and raw answers', () => {
  const sqlResult = { schema: {}, data: [{ id: 1 }] };

  function client(fetchFn: typeof globalThis.fetch) {
    return new CentiaHttpClient({
      baseUrl: 'https://api.example.com',
      fetch: fetchFn,
      auth: { getAccessToken: async () => 'test-token' },
    });
  }

  /** A fetch that never answers, but rejects with the signal's reason when aborted. */
  function hangingFetch(): typeof globalThis.fetch {
    return vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      const signal = init.signal!;
      if (signal.aborted) return reject(signal.reason);
      signal.addEventListener('abort', () => reject(signal.reason));
    })) as unknown as typeof globalThis.fetch;
  }

  it('postSqlNoToken sends no credentials even when the client has a token', async () => {
    const fetchFn = mockFetch(200, sqlResult);
    await new SqlNoToken(client(fetchFn)).postSqlNoToken('mydb', { q: 'SELECT 1', geo_format: 'wkt', base64: false });
    const [, init] = lastCall(fetchFn);
    expect((init.headers as Record<string, string>)['Authorization']).toBeUndefined();
    expect(JSON.parse(init.body as string)).toEqual({ q: 'SELECT 1', geo_format: 'wkt', base64: false });
    expect(init.signal).toBeUndefined();
  });

  it('Sql.exec sends the token and the output fields', async () => {
    const fetchFn = mockFetch(200, sqlResult);
    const result = await new Sql(client(fetchFn)).exec({ q: 'SELECT 1', srs: 25832, output_format: 'json' });
    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/sql');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer test-token');
    expect(JSON.parse(init.body as string)).toEqual({ q: 'SELECT 1', srs: 25832, output_format: 'json' });
    expect(result).toEqual(sqlResult);
  });

  it('exec passes the signal on and rejects with its reason when aborted', async () => {
    const fetchFn = hangingFetch();
    const controller = new AbortController();
    const pending = new Sql(client(fetchFn)).exec({ q: 'SELECT 1' }, { signal: controller.signal });
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalled());
    expect(lastCall(fetchFn)[1].signal).toBe(controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('timeoutMs rejects with a TimeoutError, and a caller abort still wins', async () => {
    const sqlNoToken = new SqlNoToken(client(hangingFetch()));
    await expect(sqlNoToken.postSqlNoToken('mydb', { q: 'SELECT 1' }, { timeoutMs: 10 }))
      .rejects.toMatchObject({ name: 'TimeoutError' });

    const controller = new AbortController();
    const pending = sqlNoToken.postSqlNoToken('mydb', { q: 'SELECT 1' }, { signal: controller.signal, timeoutMs: 60000 });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('execRaw and postSqlNoTokenRaw return the unread Response of a POST', async () => {
    const response = { status: 200, headers: { get: () => null }, body: 'stream' } as unknown as Response;
    const fetchFn = vi.fn().mockResolvedValue(response) as unknown as typeof globalThis.fetch;
    const http = client(fetchFn);

    expect(await new Sql(http).execRaw({ q: 'SELECT 1', output_format: 'ndjson' })).toBe(response);
    let [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/sql');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json', Authorization: 'Bearer test-token' });
    expect(JSON.parse(init.body as string)).toEqual({ q: 'SELECT 1', output_format: 'ndjson' });

    expect(await new SqlNoToken(http).postSqlNoTokenRaw('mydb', { q: 'SELECT 1', output_format: 'csv' })).toBe(response);
    [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/sql/database/mydb');
    expect((init.headers as Record<string, string>)['Authorization']).toBeUndefined();
  });

  it('the raw variants throw CentiaApiError on an error status', async () => {
    const fetchFn = mockFetch(400, { message: '[foo]: This field was not expected.', errorCode: 'INPUT_VALIDATION_ERROR' });
    await expect(new SqlNoToken(client(fetchFn)).postSqlNoTokenRaw('mydb', { q: 'SELECT 1' }))
      .rejects.toMatchObject({ status: 400, code: 'INPUT_VALIDATION_ERROR' });
  });
});
