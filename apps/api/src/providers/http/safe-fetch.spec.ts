import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { isPublicAddress, safeFetch } from './safe-fetch';

interface Reply {
  status: number;
  location?: string;
  body?: Buffer | string;
}

function fakeRequest(replies: Reply[]) {
  const calls: string[] = [];
  const request = ((url: URL, _options: unknown, callback: any) => {
    calls.push(url.href);
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
    const req = new EventEmitter() as EventEmitter & { end: () => void };
    req.end = () => {
      const res = Object.assign(new PassThrough(), {
        statusCode: reply.status,
        headers: { location: reply.location },
      });
      callback(res);
      if (!res.destroyed) res.end(reply.body ?? '');
    };
    return req;
  }) as never;
  return { request, calls };
}

const resolve = async () => ['93.184.216.34'];

describe('safeFetch', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '2002:7f00:1::',
  ])('treats %s as not public', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it('accepts public addresses', () => {
    expect(isPublicAddress('93.184.216.34')).toBe(true);
    expect(isPublicAddress('2606:4700:4700::1111')).toBe(true);
  });

  it('returns the served bytes', async () => {
    const { request } = fakeRequest([{ status: 200, body: '{"a":1}' }]);
    const result = await safeFetch('https://example.com/card.json', {
      resolve,
      request,
    });
    expect(result.status).toBe(200);
    expect(result.body.toString()).toBe('{"a":1}');
  });

  it('rejects anything but https', async () => {
    await expect(safeFetch('http://example.com/a')).rejects.toThrow('https');
    await expect(safeFetch('file:///etc/passwd')).rejects.toThrow('https');
  });

  it('rejects a literal private address', async () => {
    await expect(safeFetch('https://127.0.0.1/a')).rejects.toThrow(
      'not a public',
    );
    await expect(safeFetch('https://[::1]/a')).rejects.toThrow('not a public');
  });

  it('rejects a name that resolves to a private address', async () => {
    const { request, calls } = fakeRequest([{ status: 200 }]);
    await expect(
      safeFetch('https://example.com/a', {
        resolve: async () => ['93.184.216.34', '10.0.0.1'],
        request,
      }),
    ).rejects.toThrow('not a public');
    expect(calls).toHaveLength(0);
  });

  it('checks every redirect target', async () => {
    const { request, calls } = fakeRequest([
      { status: 302, location: 'https://169.254.169.254/latest' },
    ]);
    await expect(
      safeFetch('https://example.com/a', { resolve, request }),
    ).rejects.toThrow('not a public');
    expect(calls).toHaveLength(1);
  });

  it('follows two redirects and no more', async () => {
    const two = fakeRequest([
      { status: 301, location: '/b' },
      { status: 302, location: '/c' },
      { status: 200, body: 'ok' },
    ]);
    await expect(
      safeFetch('https://example.com/a', { resolve, request: two.request }),
    ).resolves.toMatchObject({ finalUrl: 'https://example.com/c' });

    const three = fakeRequest([{ status: 302, location: '/again' }]);
    await expect(
      safeFetch('https://example.com/a', { resolve, request: three.request }),
    ).rejects.toThrow('Too many redirects');
    expect(three.calls).toHaveLength(3);
  });

  it('rejects an oversized response', async () => {
    const { request } = fakeRequest([
      { status: 200, body: Buffer.alloc(256 * 1024 + 1) },
    ]);
    await expect(
      safeFetch('https://example.com/a', { resolve, request }),
    ).rejects.toThrow('too large');
  });
});
