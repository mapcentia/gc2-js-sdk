/**
 * @author     Martin Høgh <mh@mapcentia.com>
 * @copyright  2013-2026 MapCentia ApS
 * @license    https://opensource.org/license/mit  The MIT License
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Sql from '../Sql';
import Rpc from '../Rpc';
import { HostNotSetError } from '../http/errors';
import { clearOptions, clearTokens, setOptions } from '../util/utils';

function stubFetch() {
  const fetchFn = vi.fn(async (..._args: unknown[]) => new Response('{"data":[]}', { status: 200 }));
  vi.stubGlobal('fetch', fetchFn);
  return fetchFn;
}

const login = (host: string) => setOptions({ clientId: 'app', host, redirectUri: '' });

describe('clients on the legacy bridge', () => {
  beforeEach(() => {
    clearOptions();
    clearTokens();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearOptions();
    clearTokens();
  });

  it('Sql created before login sends to the host set afterwards', async () => {
    const fetchFn = stubFetch();
    const sql = new Sql();

    login('https://gc2.example');
    await sql.exec({ q: 'select 1' });

    expect(fetchFn).toHaveBeenCalledOnce();
    expect(fetchFn.mock.calls[0][0]).toBe('https://gc2.example/api/v4/sql');
  });

  it('follows the host when it changes between calls', async () => {
    const fetchFn = stubFetch();
    const sql = new Sql();

    login('https://one.example/');
    await sql.exec({ q: 'select 1' });
    login('https://two.example');
    await sql.exec({ q: 'select 1' });

    expect(fetchFn.mock.calls.map(c => c[0])).toEqual([
      'https://one.example/api/v4/sql',
      'https://two.example/api/v4/sql',
    ]);
  });

  it('Sql throws HostNotSetError without fetching when no host is set', async () => {
    const fetchFn = stubFetch();
    const sql = new Sql();

    const error = await sql.exec({ q: 'select 1' }).catch(e => e);

    expect(error).toBeInstanceOf(HostNotSetError);
    expect(error.message).toMatch(/host is not set/i);
    expect(error.message).toMatch(/sign in/i);
    expect(error.message).toContain('createCentiaClient()');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('execRaw throws HostNotSetError without fetching when no host is set', async () => {
    const fetchFn = stubFetch();

    await expect(new Sql().execRaw({ q: 'select 1' })).rejects.toBeInstanceOf(HostNotSetError);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('Rpc behaves the same: late host is used, empty host throws', async () => {
    const fetchFn = stubFetch();
    const rpc = new Rpc();

    await expect(rpc.call({ jsonrpc: '2.0', method: 'm', id: 1 })).rejects.toBeInstanceOf(HostNotSetError);
    expect(fetchFn).not.toHaveBeenCalled();

    login('https://gc2.example');
    await rpc.call({ jsonrpc: '2.0', method: 'm', id: 1 });
    expect(fetchFn.mock.calls[0][0]).toBe('https://gc2.example/api/v4/call');
  });
});
