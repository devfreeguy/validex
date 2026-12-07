import { ConcordiumConfigService } from '@/config/concordium.config';
import axios from 'axios';
import { CacheService } from '@/cache/cache.service';
import { ConcordiumRegistryProvider } from './concordium-registry.provider';

jest.mock('axios');

const BADGE = 'JyP9XhWi7SMJS7WQfCw7V';

// No environment overrides: the built-in testnet endpoints.
const config = new ConcordiumConfigService({
  get: () => undefined,
} as never);

describe('ConcordiumRegistryProvider', () => {
  const get = axios.get as jest.Mock;
  const post = axios.post as jest.Mock;
  let store: Map<string, unknown>;
  let set: jest.Mock;
  let provider: ConcordiumRegistryProvider;

  const toolResult = (body: unknown) => ({
    data: { result: { content: [{ text: JSON.stringify(body) }] } },
  });
  const contractInfo = (network = 'testnet') => ({
    network,
    cis8004_contract: { index: 12802, subindex: 0 },
  });
  const tokenAddress = {
    token_address: BADGE,
    contract_index: 12802,
    token_id: '1482',
  };
  const agent = (token_id: number, network = 'testnet') => ({
    network,
    token_id,
    agent_uri: 'https://example.com/card.json',
    status: 'Active',
  });
  const badgeCheck = (network = 'testnet') => ({
    network,
    token_id: 1482,
    badge_valid: true,
    on_chain: { status: 'Active' },
    checks: { status_active: true },
  });

  beforeEach(() => {
    jest.resetAllMocks();
    store = new Map();
    set = jest.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    });
    provider = new ConcordiumRegistryProvider(
      {
        get: async (key: string) => store.get(key),
        set,
      } as unknown as CacheService,
      config,
    );
  });

  describe('testnet only', () => {
    it('names testnet on every REST, indexer and MCP call', async () => {
      get.mockResolvedValue({ data: { network: 'testnet' } });
      post
        .mockResolvedValueOnce(toolResult(contractInfo()))
        .mockResolvedValueOnce(toolResult(tokenAddress));

      await provider.searchAgentsByDomain('example.com');
      await provider.checkBadge(BADGE);
      await provider.verifyAgentCard(BADGE);
      await provider.getBadge(1482);

      expect(get).toHaveBeenCalledTimes(3);
      for (const [, options] of get.mock.calls) {
        expect(options.params.network).toBe('testnet');
        expect(options.timeout).toBe(8000);
      }
      expect(post).toHaveBeenCalledTimes(2);
      for (const [, body, options] of post.mock.calls) {
        expect(body.params.arguments.network).toBe('testnet');
        expect(options.timeout).toBe(8000);
      }
    });

    it.each(['mainnet', 'devnet', undefined])(
      'discards a response for network %s',
      async (network) => {
        const foreign = { ...badgeCheck(), network, match: true, agents: [] };
        get.mockResolvedValue({ data: foreign });
        post.mockResolvedValue(
          toolResult({ ...contractInfo(), network: network ?? null }),
        );

        expect(await provider.searchAgentsByDomain('example.com')).toBeNull();
        expect(await provider.checkBadge(BADGE)).toBeNull();
        expect(await provider.verifyAgentCard(BADGE)).toBeNull();
        expect(await provider.getBadge(1482)).toBeNull();
        expect(set).not.toHaveBeenCalled();
      },
    );

    it('drops individual search results from another network', async () => {
      get.mockResolvedValue({
        data: {
          network: 'testnet',
          agents: [agent(1), agent(2, 'mainnet'), agent(3, 'devnet')],
        },
      });

      const agents = await provider.searchAgentsByDomain('example.com');

      expect(agents?.map((a) => a.token_id)).toEqual([1]);
    });

    it('rejects a token address that reports another network', async () => {
      post
        .mockResolvedValueOnce(toolResult(contractInfo()))
        .mockResolvedValueOnce(
          toolResult({ ...tokenAddress, network: 'mainnet' }),
        );

      expect(await provider.getBadge(1482)).toBeNull();
    });
  });

  it('derives the badge from the testnet registry contract', async () => {
    post
      .mockResolvedValueOnce(toolResult(contractInfo()))
      .mockResolvedValueOnce(toolResult(tokenAddress));

    expect(await provider.getBadge(1482)).toBe(BADGE);
    expect(post.mock.calls[1][1].params).toEqual({
      name: 'token_address',
      arguments: {
        contract_index: 12802,
        contract_subindex: 0,
        token_id: 1482,
        network: 'testnet',
      },
    });
  });

  it.each([
    ['another token', { ...tokenAddress, token_id: '7' }],
    ['another contract', { ...tokenAddress, contract_index: 10082 }],
    ['a malformed badge', { ...tokenAddress, token_address: '../x' }],
  ])('rejects a token address for %s', async (_, body) => {
    post
      .mockResolvedValueOnce(toolResult(contractInfo()))
      .mockResolvedValueOnce(toolResult(body));

    expect(await provider.getBadge(1482)).toBeNull();
  });

  it('caches successes for 6 hours under a testnet key', async () => {
    get.mockResolvedValue({ data: badgeCheck() });

    await provider.checkBadge(BADGE);
    await provider.checkBadge(BADGE);

    expect(get).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(
      `concordium:testnet:checkBadge:${BADGE}`,
      badgeCheck(),
      21_600_000,
    );
  });

  it('returns null without caching when a request fails', async () => {
    get.mockRejectedValue(new Error('timeout'));
    post.mockRejectedValue(new Error('429'));

    expect(await provider.searchAgentsByDomain('example.com')).toBeNull();
    expect(await provider.getBadge(1482)).toBeNull();
    expect(set).not.toHaveBeenCalled();
  });

  it('returns null for an MCP tool error', async () => {
    post.mockResolvedValue({
      data: { result: { isError: true, content: [{ text: 'bad input' }] } },
    });

    expect(await provider.getBadge(1482)).toBeNull();
  });

  it('never throws when the cache is down', async () => {
    const broken = new ConcordiumRegistryProvider(
      {
        get: async () => {
          throw new Error('redis down');
        },
      } as unknown as CacheService,
      config,
    );

    await expect(broken.checkBadge(BADGE)).resolves.toBeNull();
  });
});
