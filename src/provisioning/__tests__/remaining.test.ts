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

describe('MetadataWrite', () => {
  it('patchMetaData sends PATCH 303 to /meta and returns location', async () => {
    const fetchFn = mockFetch(303, null, { location: '/api/v4/meta' });
    const client = createClient(fetchFn);

    const res = await client.provisioning.metadata.patchMetaData({
      relations: {
        'public.cities': { title: 'Cities', abstract: 'World cities' },
      },
    });

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/meta');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({
      relations: {
        'public.cities': { title: 'Cities', abstract: 'World cities' },
      },
    });
    expect(res).toEqual({ location: '/api/v4/meta' });
  });

  it('patchMetaData sends relation and column settings unchanged', async () => {
    const fetchFn = mockFetch(303, null, { location: '/api/v4/meta' });
    const client = createClient(fetchFn);
    const body = {
      relations: {
        'my_schema.roads': {
          authentication: 'Read/write' as const,
          enable_ows: true,
          editable: false,
          skip_conflict: true,
          note: null,
          legend_url: 'https://example.com/legend.png',
          wms_source: '',
          fields: {
            name: { searchable: true, filter: true, link: true, link_prefix: 'https://example.com/', template: null },
            secret: { ignore: true },
          },
        },
      },
    };

    await client.provisioning.metadata.patchMetaData(body);

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/meta');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual(body);
  });

  it('getMetaData returns relation and column settings', async () => {
    const body = {
      relations: {
        'my_schema.roads': {
          authentication: 'Write',
          enable_ows: true,
          not_queryable: false,
          note: null,
          wms_source: null,
          fields: { name: { mouseover: true, ignore: false, desc: 'Road name', content: 'plain' } },
        },
      },
    };
    const fetchFn = mockFetch(200, body);
    const client = createClient(fetchFn);

    const res = await client.provisioning.metadata.getMetaData('my_schema.roads');
    const rel = res.relations['my_schema.roads'];

    expect(rel.authentication).toBe('Write');
    expect(rel.enable_ows).toBe(true);
    expect(rel.wms_source).toBeNull();
    expect(rel.fields.name.mouseover).toBe(true);
    expect(rel.fields.name.content).toBe('plain');
  });

  it('getMetaData sends GET to /meta/{query} with noRestriction', async () => {
    const body = {
      relations: {
        'geus.boringer': {
          sort_id: 0,
          _schema: 'geus',
          _rel: 'boringer',
          _srid: 25832,
          fields: { id: { _type: 'integer', alias: null, queryable: false } },
        },
      },
    };
    const fetchFn = mockFetch(200, body);
    const client = createClient(fetchFn);

    const res = await client.provisioning.metadata.getMetaData('geus.boringer', { noRestriction: true });

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/meta/geus.boringer?noRestriction=true');
    expect(init.method).toBe('GET');
    expect(res).toEqual(body);
  });

  it('getMetaData joins an array query with commas and keeps tag: prefix', async () => {
    const fetchFn = mockFetch(200, { relations: {} });
    const client = createClient(fetchFn);

    await client.provisioning.metadata.getMetaData(['public', 'tag:roads']);

    const [url] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/meta/public,tag:roads');
  });

  it('getMetaData normalises an empty relations array to an object', async () => {
    const fetchFn = mockFetch(200, { relations: [] });
    const client = createClient(fetchFn);

    const res = await client.provisioning.metadata.getMetaData('public');

    expect(res).toEqual({ relations: {} });
  });

  it('getMetaDataPublic sends GET to /meta/database/{database}/{query} without credentials', async () => {
    const body = {
      relations: {
        'dagi.kommune': { sort_id: 120, _schema: 'dagi', _rel: 'kommune', _srid: 25832, fields: {} },
      },
    };
    const fetchFn = mockFetch(200, body);
    const client = createClient(fetchFn);

    const res = await client.provisioning.metadata.getMetaDataPublic('mydb', 'dagi.kommune');

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/meta/database/mydb/dagi.kommune');
    expect(init.method).toBe('GET');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBeUndefined();
    expect(headers['Content-Type']).toBeUndefined();
    expect(res).toEqual(body);
  });

  it('getMetaDataPublic without a query asks for the whole database', async () => {
    const fetchFn = mockFetch(200, { relations: {} });
    const client = createClient(fetchFn);

    await client.provisioning.metadata.getMetaDataPublic('my db');
    expect(lastCall(fetchFn)[0]).toBe('https://api.example.com/api/v4/meta/database/my%20db');

    await client.provisioning.metadata.getMetaDataPublic('mydb', []);
    expect(lastCall(fetchFn)[0]).toBe('https://api.example.com/api/v4/meta/database/mydb');
  });

  it('getMetaDataPublic joins several queries, keeps tag: and sends noRestriction', async () => {
    const fetchFn = mockFetch(200, { relations: {} });
    const client = createClient(fetchFn);

    await client.provisioning.metadata.getMetaDataPublic('mydb', ['dagi', 'tag:test-tag'], { noRestriction: true });
    expect(lastCall(fetchFn)[0]).toBe('https://api.example.com/api/v4/meta/database/mydb/dagi,tag:test-tag?noRestriction=true');

    await client.provisioning.metadata.getMetaDataPublic('mydb', 'dagi.a, dagi.b');
    expect(lastCall(fetchFn)[0]).toBe('https://api.example.com/api/v4/meta/database/mydb/dagi.a,dagi.b');
  });

  it('getMetaDataPublic normalises an empty relations array to an object', async () => {
    const fetchFn = mockFetch(200, { relations: [] });
    const client = createClient(fetchFn);

    expect(await client.provisioning.metadata.getMetaDataPublic('mydb', 'secret.layer')).toEqual({ relations: {} });
  });

  it('getMetaDataPublic throws CentiaApiError for an unknown database', async () => {
    const fetchFn = mockFetch(404, { success: false, message: 'Database not found', code: 404, errorCode: 'DATABASE_NOT_FOUND' });
    const client = createClient(fetchFn);

    await expect(client.provisioning.metadata.getMetaDataPublic('nope'))
      .rejects.toMatchObject({ status: 404, code: 'DATABASE_NOT_FOUND' });
  });

  it('getMetaConfig sends GET to /meta-config and returns fieldsets', async () => {
    const config = [
      {
        fieldsetName: 'Layer type',
        fields: [
          {
            name: 'vidi_layer_type',
            type: 'checkboxgroup',
            title: 'Type',
            values: [{ name: 'Vector', value: 'v' }],
            default: 't',
          },
          { name: 'vidi_layer_editable', type: 'checkbox', title: 'Editable', default: false },
        ],
      },
    ];
    const fetchFn = mockFetch(200, config);
    const client = createClient(fetchFn);

    const res = await client.provisioning.metadata.getMetaConfig();

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/meta-config');
    expect(init.method).toBe('GET');
    expect(res).toEqual(config);
  });

  it('getMetaValues sends GET to /meta-values and returns groups and tags', async () => {
    const values = { groups: ['Veje'], tags: ['plan', 'vand, spildevand'] };
    const fetchFn = mockFetch(200, values);
    const client = createClient(fetchFn);

    const res = await client.provisioning.metadata.getMetaValues();

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/meta-values');
    expect(init.method).toBe('GET');
    expect(res).toEqual(values);
  });
});

describe('TypeScriptInterfaces', () => {
  it('getTypeScript sends GET to /interfaces with text/plain Accept', async () => {
    const tsCode = 'export interface MyMethod { id: number; }';
    // Simulate a text/plain response (not JSON-wrapped)
    const fetchFn = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => tsCode,
      headers: { get: () => null },
    } as unknown as Response);
    const client = createClient(fetchFn);

    const result = await client.provisioning.typeScript.getTypeScript();

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/interfaces');
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>)['Accept']).toBe('text/plain');
    expect(result).toBe(tsCode);
  });
});

describe('FileImport', () => {
  it('postFileUpload sends POST with null contentType', async () => {
    const fetchFn = mockFetch(201, { filename: 'test.csv' });
    const client = createClient(fetchFn);

    const formData = new FormData();
    formData.append('file', new Blob(['data']), 'test.csv');

    const result = await client.provisioning.fileImport.postFileUpload(formData);

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/file/upload');
    expect(init.method).toBe('POST');
    expect(result).toEqual({ filename: 'test.csv' });
  });

  it('postFileUpload sends chunked requests when chunkSize is set', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      status: 201,
      text: async () => JSON.stringify({ filename: 'big.gpkg' }),
      headers: { get: () => null },
    } as unknown as Response);
    const client = createClient(fetchFn);

    // Create a 10-byte file so we get 3 chunks with chunkSize=4
    const file = new File(['0123456789'], 'big.gpkg');
    const formData = new FormData();
    formData.append('filename', file);

    const result = await client.provisioning.fileImport.postFileUpload(formData, {
      chunkSize: 4,
    });

    expect(result).toEqual({ filename: 'big.gpkg' });
    expect(fetchFn).toHaveBeenCalledTimes(3);

    // Verify each call has correct query params
    const calls = (fetchFn as ReturnType<typeof vi.fn>).mock.calls as [string, RequestInit][];
    expect(calls[0][0]).toContain('chunk=0');
    expect(calls[0][0]).toContain('chunks=3');
    expect(calls[1][0]).toContain('chunk=1');
    expect(calls[2][0]).toContain('chunk=2');
  });

  it('postFileUpload throws if FormData has no "filename" entry for chunked upload', async () => {
    const fetchFn = mockFetch(201, {});
    const client = createClient(fetchFn);

    const formData = new FormData();
    formData.append('other', new Blob(['data']));

    await expect(
      client.provisioning.fileImport.postFileUpload(formData, { chunkSize: 1024 }),
    ).rejects.toThrow('FormData must contain a "filename" entry');
  });

  it('postFileProcess sends POST with body', async () => {
    const processResult = { rows: 100 };
    const fetchFn = mockFetch(201, processResult);
    const client = createClient(fetchFn);

    const result = await client.provisioning.fileImport.postFileProcess({
      file: 'test.csv',
      schema: 'public',
      import: true,
    });

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/file/process');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      file: 'test.csv',
      schema: 'public',
      import: true,
    });
    expect(result).toEqual(processResult);
  });
});

describe('GitCommit', () => {
  it('postCommit sends POST to /commit', async () => {
    const commitResult = { message: 'committed' };
    const fetchFn = mockFetch(200, commitResult);
    const client = createClient(fetchFn);

    const result = await client.provisioning.gitCommit.postCommit({
      schema: 'public',
      repo: 'https://github.com/example/repo.git',
      message: 'feat: add cities table',
    });

    const [url, init] = lastCall(fetchFn);
    expect(url).toBe('https://api.example.com/api/v4/commit');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      schema: 'public',
      repo: 'https://github.com/example/repo.git',
      message: 'feat: add cities table',
    });
    expect(result).toEqual(commitResult);
  });
});
