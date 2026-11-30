import { isAgentHostedOnDomain, toCompanyHostname } from './domain-match.util';

describe('isAgentHostedOnDomain', () => {
  const card = '/.well-known/agent-card.json';

  it.each([
    [`https://example.com${card}`, 'example.com'],
    [`https://agents.example.com${card}`, 'example.com'],
    [`https://a.b.example.com${card}`, 'example.com'],
    [`https://www.example.com${card}`, 'example.com'],
    [`https://example.com${card}`, 'www.example.com'],
    [`HTTPS://EXAMPLE.COM${card}`, 'Example.com'],
    [`https://example.com:8443${card}`, 'example.com'],
    [`https://example.com.${card}`, 'example.com'],
    [`http://example.com${card}`, 'example.com'],
    [`https://xn--bcher-kva.example${card}`, 'bücher.example'],
  ])('accepts %s for %s', (agentUri, domain) => {
    expect(isAgentHostedOnDomain(agentUri, domain)).toBe(true);
  });

  it.each([
    [`https://example.com.evil.io${card}`, 'example.com'],
    [`https://notexample.com${card}`, 'example.com'],
    [`https://evil.io/example.com${card}`, 'example.com'],
    [`https://evil.io/?u=https://example.com`, 'example.com'],
    [`https://example.com@evil.io${card}`, 'example.com'],
    [`https://evil.io#example.com`, 'example.com'],
    [`https://example.com${card}`, 'agents.example.com'],
    [`ipfs://example.com${card}`, 'example.com'],
    ['<script src="https://example.com/x.js"></script>', 'example.com'],
    ['example.com', 'example.com'],
    ['', 'example.com'],
    [null, 'example.com'],
    [`https://example.com${card}`, 'com'],
    [`https://example.com${card}`, 'expressjs/express'],
    [`https://example.com${card}`, ''],
    [`https://5.10.0.0.1${card}`, '10.0.0.1'],
  ])('rejects %s for %s', (agentUri, domain) => {
    expect(isAgentHostedOnDomain(agentUri, domain)).toBe(false);
  });
});

describe('shared hosting', () => {
  const uri = (host: string) => `https://${host}/card.json`;

  it.each([
    'vercel.app',
    'www.vercel.app',
    'github.io',
    'netlify.app',
    'co.uk',
  ])('treats the public suffix %s as owned by no company', (suffix) => {
    expect(toCompanyHostname(suffix)).toBeNull();
    expect(isAgentHostedOnDomain(uri(`x.${suffix}`), suffix)).toBe(false);
    expect(isAgentHostedOnDomain(uri(suffix), suffix)).toBe(false);
  });

  it.each(['vercel.app', 'github.io'])(
    'matches only below the checked name under %s',
    (suffix) => {
      const company = `x.${suffix}`;

      expect(toCompanyHostname(company)).toBe(company);
      expect(isAgentHostedOnDomain(uri(company), company)).toBe(true);
      expect(isAgentHostedOnDomain(uri(`api.${company}`), company)).toBe(true);
      expect(isAgentHostedOnDomain(uri(`y.${suffix}`), company)).toBe(false);
      expect(isAgentHostedOnDomain(uri(`notx.${suffix}`), company)).toBe(false);
      expect(isAgentHostedOnDomain(uri(suffix), company)).toBe(false);
    },
  );

  it('still accepts an ordinary registrable domain and an IP address', () => {
    expect(toCompanyHostname('example.co.uk')).toBe('example.co.uk');
    expect(toCompanyHostname('10.0.0.1')).toBe('10.0.0.1');
  });
});

describe('toCompanyHostname', () => {
  it('normalises case, www and the trailing dot', () => {
    expect(toCompanyHostname('WWW.Example.COM.')).toBe('example.com');
  });

  it.each(['localhost', 'org/repo', 'a b.com', 'user@example.com'])(
    'returns null for %s',
    (value) => {
      expect(toCompanyHostname(value)).toBeNull();
    },
  );
});
