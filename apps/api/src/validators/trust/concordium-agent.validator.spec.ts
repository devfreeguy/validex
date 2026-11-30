import {
  CompanyEntity,
  ValidationResult,
  ValidatorCategory,
  ValidatorStatus,
  ValidatorTier,
} from '@/analysis/analysis.types';
import {
  BadgeCheck,
  ConcordiumRegistryProvider,
  RegistryAgent,
} from '@/providers/concordium/concordium-registry.provider';
import { ConfidenceEngine } from '@/engine/confidence.engine';
import { EvidenceAggregator } from '@/engine/evidence.aggregator';
import { ScoreEngine } from '@/engine/score.engine';
import { ConcordiumAgentValidator } from './concordium-agent.validator';

const entity: CompanyEntity = {
  domain: 'example.com',
  canonicalUrl: 'https://example.com',
  hostname: 'example.com',
  rawTarget: 'example.com',
};

const agent = (
  token_id: number,
  overrides: Partial<RegistryAgent> = {},
): RegistryAgent => ({
  token_id,
  agent_uri: 'https://example.com/.well-known/agent-card.json',
  status: 'Active',
  ...overrides,
});

interface Fixture {
  status?: string;
  badgeValid?: boolean;
  cardFetched?: boolean;
  hashMatches?: boolean;
  match?: boolean | null;
}

describe('ConcordiumAgentValidator', () => {
  const registry = {
    searchAgentsByDomain: jest.fn(),
    getBadge: jest.fn(),
    checkBadge: jest.fn(),
    verifyAgentCard: jest.fn(),
  };
  const validator = new ConcordiumAgentValidator(
    registry as unknown as ConcordiumRegistryProvider,
  );

  /** Registers agents and how the registry judges each one. */
  function given(agents: RegistryAgent[], verdicts: Record<number, Fixture>) {
    const idOf = (badge: string) => Number(badge.replace('badge', ''));
    registry.searchAgentsByDomain.mockResolvedValue(agents);
    registry.getBadge.mockImplementation(async (id: number) => `badge${id}`);
    registry.checkBadge.mockImplementation(
      async (badge: string): Promise<BadgeCheck> => {
        const v = verdicts[idOf(badge)] ?? {};
        const status = v.status ?? 'Active';
        return {
          network: 'testnet',
          token_id: idOf(badge),
          badge_valid: v.badgeValid ?? true,
          on_chain: { status },
          checks: {
            status_active: status === 'Active',
            card_fetched: v.cardFetched ?? true,
            hash_matches_on_chain: v.hashMatches ?? true,
          },
        };
      },
    );
    registry.verifyAgentCard.mockImplementation(async (badge: string) => ({
      network: 'testnet',
      match:
        verdicts[idOf(badge)]?.match === undefined
          ? true
          : verdicts[idOf(badge)].match,
    }));
  }

  const expectNoAgent = (result: ValidationResult) => {
    expect(result.status).toBe(ValidatorStatus.UNAVAILABLE);
    expect(result.score).toBeNull();
    expect(result.confidence).toBe(0);
    expect(result.optional).toBe(true);
    expect(result.cacheTtlSeconds).toBeUndefined();
    expect(result.evidence[0].statement).toBe(
      'No Concordium-registered agent is hosted on this domain.',
    );
  };

  const expectOutage = (result: ValidationResult) => {
    expect(result.status).toBe(ValidatorStatus.UNAVAILABLE);
    expect(result.score).toBeNull();
    expect(result.optional).toBe(true);
    expect(result.cacheTtlSeconds).toBe(300);
  };

  beforeEach(() => jest.resetAllMocks());

  it('declares the specified attributes', () => {
    expect(validator).toMatchObject({
      validatorId: 'concordium_agent',
      name: 'Concordium Verified Agent',
      category: ValidatorCategory.TRUST,
      tier: ValidatorTier.QUICK,
      weight: 6,
      maxScore: 10,
      ttlSeconds: 21_600,
      optional: true,
    });
  });

  it('scores 10 for an active agent with a valid badge and card', async () => {
    given([agent(1)], {});

    const result = await validator.execute(entity);
    const url =
      'https://agent-registry-mcp.concordium.com/v1/check-badge/badge1?network=testnet';

    expect(result).toMatchObject({
      status: ValidatorStatus.SUCCESS,
      score: 10,
      confidence: 95,
      source: { name: 'Concordium Agent Registry', url },
      metadata: {
        network: 'testnet',
        tokenId: 1,
        badge: 'badge1',
        agentUri: 'https://example.com/.well-known/agent-card.json',
      },
    });
    expect(result.evidence[0].url).toBe(url);
    expect(result.evidence[0].statement).toContain('#1');
    expect(result.evidence[0].statement).toContain('badge1');
    expect(result.evidence[0].statement).toContain('Active');
    expect(result.cacheTtlSeconds).toBeUndefined();
  });

  it('scores 5 for a matching card with an invalid badge block', async () => {
    given([agent(1)], { 1: { badgeValid: false } });

    const result = await validator.execute(entity);

    expect(result).toMatchObject({
      status: ValidatorStatus.SUCCESS,
      score: 5,
      confidence: 80,
    });
    expect(result.evidence[0].statement).toContain('badge block');
  });

  it.each([
    [
      'an unreachable card',
      {
        cardFetched: false,
        hashMatches: false,
        badgeValid: false,
        match: false,
      },
    ],
    ['a hash mismatch', { hashMatches: false, match: false }],
    ['a mismatch seen only by verify-agent-card', { match: false }],
    ['a card that could not be compared', { match: null }],
    ['an on-chain revocation the indexer missed', { status: 'Revoked' }],
  ])('is unavailable for %s', async (_, verdict) => {
    given([agent(1)], { 1: verdict });

    expectNoAgent(await validator.execute(entity));
  });

  it('is unavailable, without checking, when every agent is revoked', async () => {
    given(
      [agent(1, { status: 'Revoked' }), agent(2, { status: 'Revoked' })],
      {},
    );

    expectNoAgent(await validator.execute(entity));
    expect(registry.getBadge).not.toHaveBeenCalled();
  });

  it('keeps the best result across matching agents', async () => {
    given([agent(1), agent(2), agent(3)], {
      1: {},
      2: { badgeValid: false },
      3: { match: false },
    });

    expect(await validator.execute(entity)).toMatchObject({
      score: 10,
      metadata: { tokenId: 1 },
    });
  });

  it('checks at most 5 unrevoked agents, newest first', async () => {
    given(
      [
        ...[1, 2, 3, 4, 5, 6].map((id) => agent(id)),
        agent(7, { status: 'Revoked' }),
        agent(8),
      ],
      {},
    );

    await validator.execute(entity);

    expect(registry.getBadge.mock.calls.map(([id]) => id)).toEqual([
      8, 6, 5, 4, 3,
    ]);
  });

  it('is unavailable when no agent matches', async () => {
    given([], {});

    expectNoAgent(await validator.execute(entity));
  });

  it('discards look-alike domains without checking them', async () => {
    given(
      [
        agent(1, { agent_uri: 'https://notexample.com/card.json' }),
        agent(2, { agent_uri: 'https://example.com.evil.io/card.json' }),
        agent(3, { agent_uri: null }),
      ],
      {},
    );

    expectNoAgent(await validator.execute(entity));
    expect(registry.getBadge).not.toHaveBeenCalled();
  });

  it('accepts an agent on a subdomain', async () => {
    given(
      [agent(1, { agent_uri: 'https://agents.example.com/card.json' })],
      {},
    );

    expect((await validator.execute(entity)).score).toBe(10);
  });

  describe.each(['vercel.app', 'github.io'])('shared hosting: %s', (suffix) => {
    const on = (host: string) =>
      agent(1, { agent_uri: `https://${host}/card.json` });

    it('is unavailable for the suffix itself, without calling the registry', async () => {
      given([on(`anyone.${suffix}`)], {});

      const result = await validator.execute({ ...entity, domain: suffix });

      expectNoAgent(result);
      expect(registry.searchAgentsByDomain).not.toHaveBeenCalled();
    });

    it('accepts an agent below the checked domain', async () => {
      given([on(`api.x.${suffix}`)], {});

      const result = await validator.execute({
        ...entity,
        domain: `x.${suffix}`,
      });

      expect(result.score).toBe(10);
    });

    it('rejects a sibling on the same host', async () => {
      given([on(`y.${suffix}`)], {});

      const result = await validator.execute({
        ...entity,
        domain: `x.${suffix}`,
      });

      expectNoAgent(result);
      expect(registry.getBadge).not.toHaveBeenCalled();
    });
  });

  it('skips the registry for a target that is not a domain', async () => {
    const result = await validator.execute({ ...entity, domain: 'org/repo' });

    expectNoAgent(result);
    expect(registry.searchAgentsByDomain).not.toHaveBeenCalled();
  });

  it.each([
    'searchAgentsByDomain',
    'getBadge',
    'checkBadge',
    'verifyAgentCard',
  ] as const)(
    'is unavailable for 300s, not an error, when %s returns null',
    async (method) => {
      given([agent(1)], {});
      registry[method].mockResolvedValue(null);

      expectOutage(await validator.execute(entity));
    },
  );

  it('is unavailable, not an error, when the provider throws', async () => {
    registry.searchAgentsByDomain.mockRejectedValue(new Error('boom'));

    expectOutage(await validator.execute(entity));
  });

  it('does not settle for 5 when another agent could not be checked', async () => {
    given([agent(1), agent(2)], { 1: { badgeValid: false } });
    const working = registry.checkBadge.getMockImplementation()!;
    registry.checkBadge.mockImplementation(async (badge: string) =>
      badge === 'badge2' ? null : working(badge),
    );

    expectOutage(await validator.execute(entity));
  });

  it('still scores 10 when a different agent could not be checked', async () => {
    given([agent(1), agent(2)], {});
    const working = registry.checkBadge.getMockImplementation()!;
    registry.checkBadge.mockImplementation(async (badge: string) =>
      badge === 'badge2' ? null : working(badge),
    );

    expect((await validator.execute(entity)).score).toBe(10);
  });

  it('treats a verdict for a different token as unchecked', async () => {
    given([agent(1)], {});
    registry.getBadge.mockResolvedValue('badge999');

    expectOutage(await validator.execute(entity));
  });

  it('leaves score and confidence unchanged when there is no agent', async () => {
    given([], {});
    const others: ValidationResult[] = [
      {
        validatorId: 'https',
        name: 'HTTPS',
        category: ValidatorCategory.TRUST,
        tier: ValidatorTier.QUICK,
        status: ValidatorStatus.SUCCESS,
        score: 7,
        maxScore: 10,
        weight: 8,
        confidence: 90,
        evidence: [],
      },
    ];
    const summarise = (results: ValidationResult[]) => {
      const report = new ScoreEngine().calculate(results);
      const { strengths, weaknesses, sources } =
        new EvidenceAggregator().aggregate(results);
      return {
        score: report.overall.score,
        category: report.categories.trust.score,
        confidence: new ConfidenceEngine().calculate(results, report),
        strengths,
        weaknesses,
        sources,
      };
    };

    const result = await validator.execute(entity);

    expect(summarise([...others, result])).toEqual(summarise(others));
  });
});
