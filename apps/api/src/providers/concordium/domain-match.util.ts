import { isIP } from 'node:net';
import { getPublicSuffix } from 'tldts';

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function normalizeHostname(hostname: string): string {
  return hostname
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '');
}

/**
 * The company domain as a comparable hostname, or null when no single company
 * can own it: a value that is not a hostname (such as the "owner/repo" form
 * used for GitHub targets), or a public suffix such as "co.uk" or "vercel.app",
 * under which unrelated parties register names.
 */
export function toCompanyHostname(domain: string): string | null {
  if (/[/\\@?#:\s]/.test(domain)) return null;
  const url = parseUrl(`https://${domain}`);
  if (!url) return null;
  const hostname = normalizeHostname(url.hostname);
  if (!hostname.includes('.')) return null;
  // Private suffixes are the shared hosting providers in the Public Suffix List.
  const suffix = getPublicSuffix(hostname, { allowPrivateDomains: true });
  return suffix === hostname ? null : hostname;
}

/**
 * True only when the agent card is hosted on the company's domain or on a
 * subdomain of it. Serving a file there is what proves control of the domain,
 * so only the parsed hostname counts, never a substring of the URL.
 */
export function isAgentHostedOnDomain(
  agentUri: string | null,
  domain: string,
): boolean {
  const company = toCompanyHostname(domain);
  if (!company || !agentUri) return false;

  const url = parseUrl(agentUri);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) {
    return false;
  }

  const host = normalizeHostname(url.hostname);
  if (host === company) return true;
  return !isIP(company) && host.endsWith(`.${company}`);
}
