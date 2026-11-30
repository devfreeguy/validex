import { Injectable, Logger } from '@nestjs/common';
import {
  CompanyEntity,
  ValidationResult,
  ValidatorCategory,
  ValidatorStatus,
  ValidatorTier,
} from '@/analysis/analysis.types';
import {
  ConcordiumRegistryProvider,
  RegistryAgent,
} from '@/providers/concordium/concordium-registry.provider';
import {
  badgeCheckUrl,
  CONCORDIUM_NETWORK,
} from '@/providers/concordium/concordium.constants';
import {
  isAgentHostedOnDomain,
  toCompanyHostname,
} from '@/providers/concordium/domain-match.util';
import { BaseValidator } from '../base.validator';

const MAX_CANDIDATES = 5;
const OUTAGE_TTL_SECONDS = 300;
const NO_AGENT_REASON =
  'No Concordium-registered agent is hosted on this domain.';
const OUTAGE_REASON = 'Concordium Agent Registry could not be reached.';

interface CheckedAgent {
  agent: RegistryAgent;
  badge: string;
}

type Inspection =
  | (CheckedAgent & { kind: 'active'; score: 10 | 5; finding: string })
  | (CheckedAgent & { kind: 'revoked' })
  /** The registry has no record of it, or reports a status we do not score. */
  | { kind: 'ignored' }
  /** A call failed, so this agent's standing is not known. */
  | { kind: 'unknown' };

/** Active agents first, then newest first. */
function byPriority(a: RegistryAgent, b: RegistryAgent): number {
  const active = Number(b.status === 'Active') - Number(a.status === 'Active');
  return active || b.token_id - a.token_id;
}

/**
 * Rewards a company whose domain hosts a Concordium-registered agent. It is
 * optional: having no agent, or a registry outage, changes neither the score
 * nor the confidence.
 */
@Injectable()
export class ConcordiumAgentValidator extends BaseValidator {
  readonly validatorId = 'concordium_agent';
  readonly name = 'Concordium Verified Agent';
  readonly category = ValidatorCategory.TRUST;
  readonly tier = ValidatorTier.QUICK;
  readonly weight = 6;
  readonly maxScore = 10;
  readonly ttlSeconds = 21_600;
  override readonly optional: boolean = true;

  private readonly logger = new Logger(ConcordiumAgentValidator.name);

  constructor(private readonly registry: ConcordiumRegistryProvider) {
    super();
  }

  async execute(entity: CompanyEntity): Promise<ValidationResult> {
    try {
      return await this.evaluate(entity);
    } catch (err) {
      // Deliberately not error(): this bonus check must never lower a report
      // or mark it partial.
      this.logger.warn(`Concordium agent check failed: ${String(err)}`);
      return this.outage(entity);
    }
  }

  private async evaluate(entity: CompanyEntity): Promise<ValidationResult> {
    const domain = toCompanyHostname(entity.domain);
    if (!domain) return this.unavailable(entity, NO_AGENT_REASON);

    const found = await this.registry.searchAgentsByDomain(domain);
    if (!found) return this.outage(entity);

    const matching = found
      .filter((agent) => isAgentHostedOnDomain(agent.agent_uri, domain))
      .sort(byPriority);
    if (matching.length === 0) {
      return this.unavailable(entity, NO_AGENT_REASON);
    }

    const settled = await Promise.allSettled(
      matching.slice(0, MAX_CANDIDATES).map((agent) => this.inspect(agent)),
    );
    const inspections = settled.map((outcome): Inspection =>
      outcome.status === 'fulfilled' ? outcome.value : { kind: 'unknown' },
    );

    const best = inspections
      .flatMap((i) => (i.kind === 'active' ? [i] : []))
      .sort((a, b) => b.score - a.score)[0];

    if (best?.score === 10) {
      return this.scored(best, 10, 95, `Status: Active. ${best.finding}`);
    }
    // An unchecked agent might have been the best one.
    if (inspections.some((i) => i.kind === 'unknown')) {
      return this.outage(entity);
    }
    if (best) {
      return this.scored(best, 5, 80, `Status: Active. ${best.finding}`);
    }

    const revoked = inspections.flatMap((i) =>
      i.kind === 'revoked' ? [i] : [],
    );
    const allRevoked =
      revoked.length === inspections.length &&
      matching.slice(MAX_CANDIDATES).every((a) => a.status === 'Revoked');
    if (allRevoked) {
      return this.scored(
        revoked[0],
        1,
        85,
        `Status: Revoked. All ${matching.length} agent(s) hosted on this domain are revoked.`,
      );
    }

    return this.unavailable(entity, NO_AGENT_REASON);
  }

  private async inspect(agent: RegistryAgent): Promise<Inspection> {
    const badge = await this.registry.getBadge(agent.token_id);
    if (!badge) return { kind: 'unknown' };

    const [check, card] = await Promise.all([
      this.registry.checkBadge(badge),
      this.registry.verifyAgentCard(badge),
    ]);
    if (!check || check.token_id !== agent.token_id) return { kind: 'unknown' };
    if (!check.on_chain) return { kind: 'ignored' };
    if (check.on_chain.status === 'Revoked') {
      return { kind: 'revoked', agent, badge };
    }
    if (
      check.on_chain.status !== 'Active' ||
      check.checks.status_active !== true
    ) {
      return { kind: 'ignored' };
    }
    if (!card) return { kind: 'unknown' };

    const active = { kind: 'active' as const, agent, badge };
    if (check.checks.card_fetched !== true) {
      return {
        ...active,
        score: 5,
        finding: 'Card check: the agent card could not be fetched.',
      };
    }
    if (check.checks.hash_matches_on_chain !== true || card.match !== true) {
      return {
        ...active,
        score: 5,
        finding: 'Card check: the card does not match the on-chain hash.',
      };
    }
    if (!check.badge_valid) {
      return {
        ...active,
        score: 5,
        finding:
          'Card check: the card matches the on-chain hash, but its badge block is missing or invalid.',
      };
    }
    return {
      ...active,
      score: 10,
      finding:
        'Card check: the badge is valid and the card matches the on-chain hash.',
    };
  }

  private scored(
    { agent, badge }: CheckedAgent,
    score: number,
    confidence: number,
    finding: string,
  ): ValidationResult {
    const url = badgeCheckUrl(badge);
    // Only agents whose URI parsed as a URL on this domain reach this point.
    const agentUri = new URL(agent.agent_uri as string).href;
    return {
      validatorId: this.validatorId,
      name: this.name,
      category: this.category,
      tier: this.tier,
      status: ValidatorStatus.SUCCESS,
      score,
      maxScore: this.maxScore,
      weight: this.weight,
      confidence,
      evidence: [
        {
          statement: `Concordium testnet agent #${agent.token_id} (badge ${badge}) hosted at ${agentUri}. ${finding}`,
          source: this.validatorId,
          url,
        },
      ],
      source: { name: 'Concordium Agent Registry', url },
      metadata: {
        network: CONCORDIUM_NETWORK,
        tokenId: agent.token_id,
        badge,
        agentUri,
      },
    };
  }

  private outage(entity: CompanyEntity): ValidationResult {
    return {
      ...this.unavailable(entity, OUTAGE_REASON),
      cacheTtlSeconds: OUTAGE_TTL_SECONDS,
    };
  }
}
