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

interface HostedAgent {
  agent: RegistryAgent;
  badge: string;
  score: 10 | 5;
  finding: string;
}

type Inspection =
  | (HostedAgent & { kind: 'hosted' })
  /** Not active, or its card is not served with the on-chain hash. */
  | { kind: 'ignored' }
  /** A call failed, so this agent's standing is not known. */
  | { kind: 'unknown' };

/**
 * Rewards a company whose domain hosts the card of an active
 * Concordium-registered agent. Anyone can register an agent that points at any
 * URL, so only a card served with the exact on-chain hash counts. The check is
 * optional and never lowers a report: everything else, including a registry
 * outage, is unavailable.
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

    // Anyone can register and revoke, so revoked agents say nothing about the
    // domain owner. Newest first.
    const candidates = found
      .filter(
        (agent) =>
          agent.status !== 'Revoked' &&
          isAgentHostedOnDomain(agent.agent_uri, domain),
      )
      .sort((a, b) => b.token_id - a.token_id)
      .slice(0, MAX_CANDIDATES);
    if (candidates.length === 0) {
      return this.unavailable(entity, NO_AGENT_REASON);
    }

    const settled = await Promise.allSettled(
      candidates.map((agent) => this.inspect(agent)),
    );
    const inspections = settled.map((outcome): Inspection =>
      outcome.status === 'fulfilled' ? outcome.value : { kind: 'unknown' },
    );

    const best = inspections
      .flatMap((i) => (i.kind === 'hosted' ? [i] : []))
      .sort((a, b) => b.score - a.score)[0];

    if (best?.score === 10) return this.scored(best);
    // An unchecked agent might have been the best one.
    if (inspections.some((i) => i.kind === 'unknown')) {
      return this.outage(entity);
    }
    if (best) return this.scored(best);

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
    if (
      check.on_chain?.status !== 'Active' ||
      check.checks.status_active !== true
    ) {
      return { kind: 'ignored' };
    }
    if (!card) return { kind: 'unknown' };

    // Proof of control: the served card hashes to the on-chain value.
    if (
      check.checks.card_fetched !== true ||
      check.checks.hash_matches_on_chain !== true ||
      card.match !== true
    ) {
      return { kind: 'ignored' };
    }

    const hosted = { kind: 'hosted' as const, agent, badge };
    return check.badge_valid
      ? {
          ...hosted,
          score: 10,
          finding: 'The card matches the on-chain hash and its badge is valid.',
        }
      : {
          ...hosted,
          score: 5,
          finding:
            'The card matches the on-chain hash, but its badge block is missing or invalid.',
        };
  }

  private scored({
    agent,
    badge,
    score,
    finding,
  }: HostedAgent): ValidationResult {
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
      confidence: score === 10 ? 95 : 80,
      evidence: [
        {
          statement: `Concordium testnet agent #${agent.token_id} (badge ${badge}) is Active, with its card hosted at ${agentUri}. ${finding}`,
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
