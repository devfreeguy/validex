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
