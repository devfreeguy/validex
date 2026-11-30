import { isIP } from 'node:net';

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
 * The company domain as a comparable hostname, or null when the value is not
 * one (for example the "owner/repo" form used for GitHub targets).
 */
export function toCompanyHostname(domain: string): string | null {
  if (/[/\\@?#:\s]/.test(domain)) return null;
  const url = parseUrl(`https://${domain}`);
  if (!url) return null;
  const hostname = normalizeHostname(url.hostname);
  return hostname.includes('.') ? hostname : null;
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
