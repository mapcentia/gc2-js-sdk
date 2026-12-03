import { describe, it, expect, vi } from 'vitest';
import { createCentiaClient } from '../http/client';
import { Search } from '../search/Search';
import type { SearchSource } from '../search/Search';

function mockFetch(status: number, body: unknown): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    status,
    text: async () => (body !== null && body !== undefined ? JSON.stringify(body) : ''),
    headers: { get: () => null },
  } as unknown as Response);
}

function createHttp(fetchFn: typeof globalThis.fetch) {
  return createCentiaClient({
    baseUrl: 'https://api.example.com',
    fetch: fetchFn,
    auth: { getAccessToken: async () => 'test-token' },
  });
}

function lastCall(fetchFn: typeof globalThis.fetch) {
  const calls = (fetchFn as ReturnType<typeof vi.fn>).mock.calls;
  return calls[calls.length - 1] as [string, RequestInit];
}

const response = {
  took: 3,
  timed_out: false,
  _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
  hits: {
    total: { value: 1, relation: 'eq' },
    max_score: 0.2876821,
    hits: [{
      _index: 'mydb_my_schema_my_table', _id: '1', _score: 0.2876821,
      _source: { type: 'Feature', properties: { name: 'Findme' }, geometry: { type: 'Point', coordinates: [12.5, 55.7] } },
    }],
  },
};

const settings = { analysis: { analyzer: { my_analyzer: { type: 'custom', tokenizer: 'standard' } } } };

const BASE = 'https://api.example.com/api/v4/schemas/my_schema/tables/my_table/search';

describe('Search', () => {
  it('search sends GET with the parameters as query string', async () => {
    const fetchFn = mockFetch(200, response);
    const search = new Search(createHttp(fetchFn));

    const result = await search.search('my_schema', 'my_table', {
      q: 'properties.name:Findme', size: 20, from: undefined, _source: false, default_operator: 'AND',
    });

    const [url, init] = lastCall(fetchFn);
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(BASE);
    expect(Object.fromEntries(parsed.searchParams)).toEqual({
      q: 'properties.name:Findme', size: '20', _source: 'false', default_operator: 'AND',
    });
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer test-token');
    expect(result).toEqual(response);
    expect(result.hits.total.value).toBe(1);
  });

  it('search without parameters sends no query', async () => {
    const fetchFn = mockFetch(200, response);
    const search = new Search(createHttp(fetchFn));

    await search.search('my_schema', 'my_table');

    const [url] = lastCall(fetchFn);
    expect(url).toBe(BASE);
  });

  it('search encodes schema and table in the path', async () => {
    const fetchFn = mockFetch(200, response);
    const search = new Search(createHttp(fetchFn));

    await search.search('my schema', 'a/b');

    const [url] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/schemas/my%20schema/tables/a%2Fb/search');
  });

  it('searchPost sends the query DSL body unaltered', async () => {
    const fetchFn = mockFetch(200, response);
    const search = new Search(createHttp(fetchFn));
    const body = {
      query: { match: { 'properties.name': 'Findme' } },
      size: 5,
      sort: [{ 'properties.name.keyword': 'asc' }],
      _source: ['properties.name'],
    };

    const result = await search.searchPost<SearchSource<{ name: string }>>('my_schema', 'my_table', body);

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe(BASE);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(body);
    expect(result.hits.hits[0]._source.properties.name).toBe('Findme');
  });

  it('buildSearchIndex sends PUT without a body and returns the build result', async () => {
    const built = { index: 'mydb_my_schema_my_table', message: 'Indexed 42 documents', errors: false, errors_in: [] };
    const fetchFn = mockFetch(200, built);
    const search = new Search(createHttp(fetchFn));

    const result = await search.buildSearchIndex('my_schema', 'my_table');

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe(BASE);
    expect(init.method).toBe('PUT');
    expect(init.body).toBeUndefined();
    expect(result).toEqual(built);
    expect(result.errors).toBe(false);
  });

  it('dropSearchIndex sends DELETE and returns the drop result', async () => {
    const fetchFn = mockFetch(200, { index: 'mydb_my_schema_my_table', dropped: true });
    const search = new Search(createHttp(fetchFn));

    const result = await search.dropSearchIndex('my_schema', 'my_table');

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe(BASE);
    expect(init.method).toBe('DELETE');
    expect(result.dropped).toBe(true);
  });

  it('getSearchSettings fetches the analysis block', async () => {
    const fetchFn = mockFetch(200, settings);
    const search = new Search(createHttp(fetchFn));

    const result = await search.getSearchSettings();

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/search/settings');
    expect(init.method).toBe('GET');
    expect(result.analysis).toEqual(settings.analysis);
  });

  it('putSearchSettings sends the analysis block with PUT and returns the stored block', async () => {
    const fetchFn = mockFetch(200, settings);
    const search = new Search(createHttp(fetchFn));

    const result = await search.putSearchSettings(settings);

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/search/settings');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual(settings);
    expect(result).toEqual(settings);
  });

  it('throws CentiaApiError with the API error code', async () => {
    const notOwner = new Search(createHttp(mockFetch(403, { message: 'Forbidden', code: 'NOT_OWNER' })));
    await expect(notOwner.buildSearchIndex('my_schema', 'my_table')).rejects.toMatchObject({ status: 403, code: 'NOT_OWNER' });

    const noIndex = new Search(createHttp(mockFetch(404, { message: 'No index', code: 'INDEX_NOT_FOUND' })));
    await expect(noIndex.search('my_schema', 'my_table')).rejects.toMatchObject({ status: 404, code: 'INDEX_NOT_FOUND' });
  });

  it('searchPublic and searchPostPublic use the token-less route and send no credentials', async () => {
    const result = { took: 1, timed_out: false, hits: { total: { value: 0, relation: 'eq' }, max_score: null, hits: [] } };
    const fetchFn = mockFetch(200, result);
    const search = new Search(createHttp(fetchFn));
    const base = 'https://api.example.com/api/v4/search/database/my_db/schemas/my_schema/tables/my_table';

    expect(await search.searchPublic('my_db', 'my_schema', 'my_table', { q: 'properties.name:a', size: 5 })).toEqual(result);
    let [url, init] = lastCall(fetchFn);
    expect(url).toBe(`${base}?q=properties.name%3Aa&size=5`);
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>)['Authorization']).toBeUndefined();

    const body = { query: { match: { 'properties.name': 'a' } }, size: 5 };
    expect(await search.searchPostPublic('my_db', 'my_schema', 'my_table', body)).toEqual(result);
    [url, init] = lastCall(fetchFn);
    expect(url).toBe(base);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(body);
    expect((init.headers as Record<string, string>)['Authorization']).toBeUndefined();
  });

  it('the token-less search throws CentiaApiError with the API error code', async () => {
    const refused = new Search(createHttp(mockFetch(403, { message: 'Credentials needed', errorCode: 'AUTHENTICATION_REQUIRED' })));
    await expect(refused.searchPostPublic('my_db', 'my_schema', 'my_table', {}))
      .rejects.toMatchObject({ status: 403, code: 'AUTHENTICATION_REQUIRED' });
  });

  describe('search index jobs', () => {
    const jobs = 'https://api.example.com/api/v4/search/jobs';
    const job = { uuid: 'a1', schema: 'my_schema', table: 'my_table', index: 'db_my_schema_my_table', status: 'pending', indexed: 0 };

    it('postSearchJob queues one job (202), and an array always returns an array', async () => {
      const fetchFn = mockFetch(202, job);
      const search = new Search(createHttp(fetchFn));
      expect(await search.postSearchJob({ schema: 'my_schema', table: 'my_table' })).toEqual(job);
      const [url, init] = lastCall(fetchFn);
      expect(url).toBe(jobs);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({ schema: 'my_schema', table: 'my_table' });

      expect(await search.postSearchJob([{ schema: 'my_schema', table: 'my_table' }])).toEqual([job]);
      expect(JSON.parse(lastCall(fetchFn)[1].body as string)).toEqual([{ schema: 'my_schema', table: 'my_table' }]);
    });

    it('getSearchJobs lists with and without filters', async () => {
      const fetchFn = mockFetch(200, [job]);
      const search = new Search(createHttp(fetchFn));
      expect(await search.getSearchJobs({ status: 'running', schema: 'my_schema', table: 'my_table' })).toEqual([job]);
      expect(lastCall(fetchFn)[0]).toBe(`${jobs}?status=running&schema=my_schema&table=my_table`);
      await search.getSearchJobs();
      expect(lastCall(fetchFn)[0]).toBe(jobs);
    });

    it('getSearchJob gets one, and a uuid list always returns an array', async () => {
      const fetchFn = mockFetch(200, job);
      const search = new Search(createHttp(fetchFn));
      expect(await search.getSearchJob('a1')).toEqual(job);
      expect(lastCall(fetchFn)[0]).toBe(`${jobs}/a1`);
      expect(await search.getSearchJob(['a1'])).toEqual([job]);

      const several = mockFetch(200, [job, job]);
      expect(await new Search(createHttp(several)).getSearchJob(['a1', 'b2'])).toEqual([job, job]);
      expect(lastCall(several)[0]).toBe(`${jobs}/a1,b2`);

      const none = mockFetch(200, []);
      expect(await new Search(createHttp(none)).getSearchJob([])).toEqual([]);
      expect(none).not.toHaveBeenCalled();
    });

    it('deleteSearchJob resolves to null on 204 and to the stopping info on 202', async () => {
      const cancelled = mockFetch(204, null);
      expect(await new Search(createHttp(cancelled)).deleteSearchJob('a1')).toBeNull();
      const [url, init] = lastCall(cancelled);
      expect(url).toBe(`${jobs}/a1`);
      expect(init.method).toBe('DELETE');

      const stopping = { success: true, message: 'Stopping', uuid: ['a1', 'b2'], _links: { self: '/api/v4/search/jobs/a1,b2' } };
      const running = mockFetch(202, stopping);
      expect(await new Search(createHttp(running)).deleteSearchJob(['a1', 'b2'])).toEqual(stopping);
      expect(lastCall(running)[0]).toBe(`${jobs}/a1,b2`);
    });

    it('a relation with an active job answers 409 JOB_ACTIVE', async () => {
      const fetchFn = mockFetch(409, { message: 'Job active', errorCode: 'JOB_ACTIVE' });
      await expect(new Search(createHttp(fetchFn)).postSearchJob({ schema: 'my_schema', table: 'my_table' }))
        .rejects.toMatchObject({ status: 409, code: 'JOB_ACTIVE' });
    });
  });
});
