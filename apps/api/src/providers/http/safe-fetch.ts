import { lookup } from 'node:dns/promises';
import type { IncomingMessage } from 'node:http';
import { request as httpsRequest, RequestOptions } from 'node:https';
import { BlockList, isIP, LookupFunction } from 'node:net';

/** Why a URL was not fetched. The message is safe to show to the caller. */
export class SafeFetchError extends Error {}

export interface SafeFetchResult {
  status: number;
  body: Buffer;
  finalUrl: string;
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Replaced in tests. */
  resolve?: (hostname: string) => Promise<string[]>;
  /** Replaced in tests. */
  request?: typeof httpsRequest;
}

// Every IPv4 range that is not a public unicast address.
const privateV4 = new BlockList();
const V4_RANGES: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
];
for (const [net, prefix] of V4_RANGES) {
  privateV4.addSubnet(net, prefix, 'ipv4');
}

// For IPv6 only global unicast (2000::/3) is allowed, minus the ranges inside
// it that are reserved or tunnel to another address.
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const reservedV6 = new BlockList();
reservedV6.addSubnet('2001::', 23, 'ipv6');
reservedV6.addSubnet('2001:db8::', 32, 'ipv6');
reservedV6.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !privateV4.check(address, 'ipv4');
  if (family === 6) {
    return (
      globalV6.check(address, 'ipv6') && !reservedV6.check(address, 'ipv6')
    );
  }
  return false;
}

async function resolveAll(hostname: string): Promise<string[]> {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
}

/** Resolves once and returns the address the connection must use. */
async function publicAddressOf(
  url: URL,
  resolve: (hostname: string) => Promise<string[]>,
): Promise<string> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : await resolve(host);
  } catch {
    throw new SafeFetchError(`The host ${host} could not be resolved.`);
  }
  if (addresses.length === 0 || !addresses.every(isPublicAddress)) {
    throw new SafeFetchError(`The host ${host} is not a public address.`);
  }
  return addresses[0];
}

function parseHttps(value: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    throw new SafeFetchError('The URL is not valid.');
  }
  if (url.protocol !== 'https:') {
    throw new SafeFetchError('Only https URLs are allowed.');
  }
  if (url.username || url.password) {
    throw new SafeFetchError('The URL must not contain credentials.');
  }
  return url;
}

interface Hop {
  status: number;
  location?: string;
  body: Buffer;
}

function getOnce(
  url: URL,
  address: string,
  maxBytes: number,
  signal: AbortSignal,
  request: typeof httpsRequest,
): Promise<Hop> {
  // Connect to the address that was checked, so a second DNS answer cannot
  // point the request somewhere else.
  const pinned: LookupFunction = (_host, options, callback) => {
    const family = isIP(address);
    if (options.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
  const options: RequestOptions = {
    lookup: pinned,
    signal,
    agent: false,
    headers: { 'accept-encoding': 'identity', 'user-agent': 'Validex' },
  };

  return new Promise((resolve, reject) => {
    const fail = (error: Error) =>
      reject(
        error instanceof SafeFetchError
          ? error
          : new SafeFetchError(
              signal.aborted
                ? 'The server took too long to answer.'
                : 'The URL could not be fetched.',
            ),
      );
    const req = request(url, options, (res: IncomingMessage) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.destroy();
        resolve({
          status,
          location: res.headers.location,
          body: Buffer.alloc(0),
        });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) {
          fail(new SafeFetchError('The response is too large.'));
          res.destroy();
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve({ status, body: Buffer.concat(chunks) }));
      res.on('error', fail);
    });
    req.on('error', fail);
    req.end();
  });
}

/**
 * GET for a URL supplied by a user: https only, public addresses only
 * (checked again on every redirect), with a time limit and a size limit.
 */
export async function safeFetch(
  target: string,
  {
    timeoutMs = 5_000,
    maxBytes = 256 * 1024,
    maxRedirects = 2,
    resolve = resolveAll,
    request = httpsRequest,
  }: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = parseHttps(target);

  for (let redirects = 0; ; redirects++) {
    const address = await publicAddressOf(url, resolve);
    const hop = await getOnce(url, address, maxBytes, signal, request);
    if (hop.status < 300 || hop.status >= 400) {
      return { status: hop.status, body: hop.body, finalUrl: url.href };
    }
    if (redirects >= maxRedirects || !hop.location) {
      throw new SafeFetchError('Too many redirects.');
    }
    url = parseHttps(hop.location, url);
  }
}
