import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { CacheService } from '@/cache/cache.service';
import { CONCORDIUM_NETWORK } from './concordium.constants';
import { ConcordiumConfigService } from '@/config/concordium.config';

const REQUEST_TIMEOUT_MS = 8_000;
const CACHE_TTL_SECONDS = 6 * 60 * 60;
/** The largest page the registry's own search tool allows. */
const SEARCH_LIMIT = 200;
const BADGE_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{1,100}$/;

// Field names mirror the live responses recorded in docs/concordium/FACTS.md.

export interface RegistryAgent {
  token_id: number;
  /** Untrusted on-chain text: may be null or not a URL at all. */
  agent_uri: string | null;
  status: string;
}

export interface BadgeCheck {
  network: string;
  token_id: number;
  badge_valid: boolean;
  on_chain: { status: string } | null;
  checks: {
    status_active?: boolean;
    card_fetched?: boolean;
    hash_matches_on_chain?: boolean;
  };
}

export interface CardVerification {
  network: string;
  match: boolean | null;
}

interface ContractAddress {
  index: number;
  subindex: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTestnet(body: unknown): body is Record<string, unknown> {
  return isRecord(body) && body.network === CONCORDIUM_NETWORK;
}

/**
 * Concordium Agent Registry, testnet only. Every call names testnet and any
 * answer for another network is discarded. Never throws: failures resolve to
 * null and are not cached.
 */
@Injectable()
export class ConcordiumRegistryProvider {
  private readonly logger = new Logger(ConcordiumRegistryProvider.name);

  constructor(
    private readonly cacheService: CacheService,
    private readonly config: ConcordiumConfigService,
  ) {}

  /**
   * Indexer search. It matches any substring of the agent URI and includes
   * revoked agents, so callers must filter. It returns no badge.
   */
  async searchAgentsByDomain(domain: string): Promise<RegistryAgent[] | null> {
    return this.withCache('searchAgentsByDomain', domain, async () => {
      const body = await this.get(`${this.config.indexerUrl}/agents/search`, {
        q: domain,
        limit: SEARCH_LIMIT,
      });
      if (!isTestnet(body) || !Array.isArray(body.agents)) return null;

      return body.agents.filter(isTestnet).flatMap((agent) =>
        typeof agent.token_id === 'number' && typeof agent.status === 'string'
          ? [
              {
                token_id: agent.token_id,
                agent_uri:
                  typeof agent.agent_uri === 'string' ? agent.agent_uri : null,
                status: agent.status,
              },
            ]
          : [],
      );
    });
  }

  /** The badge is the agent's CIS-2 token address. */
  async getBadge(tokenId: number): Promise<string | null> {
    return this.withCache('getBadge', String(tokenId), async () => {
      const contract = await this.getRegistryContract();
      if (!contract) return null;

      // token_address is pure encoding and reports no network, which is why
      // the contract comes from a verified testnet contract_info response.
      const body = await this.callTool('token_address', {
        contract_index: contract.index,
        contract_subindex: contract.subindex,
        token_id: tokenId,
      });
      if (
        !isRecord(body) ||
        (body.network !== undefined && body.network !== CONCORDIUM_NETWORK) ||
        body.contract_index !== contract.index ||
        String(body.token_id) !== String(tokenId) ||
        typeof body.token_address !== 'string' ||
        !BADGE_PATTERN.test(body.token_address)
      ) {
        return null;
      }
      return body.token_address;
    });
  }

  async checkBadge(badge: string): Promise<BadgeCheck | null> {
    return this.withCache('checkBadge', badge, async () => {
      const body = await this.get(
        `${this.config.registryUrl}/v1/check-badge/${encodeURIComponent(badge)}`,
      );
      if (
        !isTestnet(body) ||
        typeof body.token_id !== 'number' ||
        typeof body.badge_valid !== 'boolean' ||
        !isRecord(body.checks)
      ) {
        return null;
      }
      return body as unknown as BadgeCheck;
    });
  }

  async verifyAgentCard(badge: string): Promise<CardVerification | null> {
    return this.withCache('verifyAgentCard', badge, async () => {
      const body = await this.get(
        `${this.config.registryUrl}/v1/verify-agent-card/${encodeURIComponent(badge)}`,
      );
      if (
        !isTestnet(body) ||
        (typeof body.match !== 'boolean' && body.match !== null)
      ) {
        return null;
      }
      return body as unknown as CardVerification;
    });
  }

  private async getRegistryContract(): Promise<ContractAddress | null> {
    return this.withCache('getRegistryContract', 'cis8004', async () => {
      const body = await this.callTool('contract_info', {});
      if (!isTestnet(body) || !isRecord(body.cis8004_contract)) return null;
      const { index, subindex } = body.cis8004_contract;
      return typeof index === 'number' && typeof subindex === 'number'
        ? { index, subindex }
        : null;
    });
  }

  private async get(
    url: string,
    params: Record<string, string | number> = {},
  ): Promise<unknown> {
    const response = await axios.get<unknown>(url, {
      params: { ...params, network: CONCORDIUM_NETWORK },
      timeout: REQUEST_TIMEOUT_MS,
    });
    return response.data;
  }

  /** MCP JSON-RPC tool call. The tool result is a JSON string. */
  private async callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const response = await axios.post<{
      result?: { isError?: boolean; content?: Array<{ text?: string }> };
    }>(
      `${this.config.registryUrl}/mcp`,
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name,
          arguments: { ...args, network: CONCORDIUM_NETWORK },
        },
      },
      { timeout: REQUEST_TIMEOUT_MS },
    );

    const result = response.data.result;
    const text = result?.content?.[0]?.text;
    if (!result || result.isError || !text) return null;
    return JSON.parse(text) as unknown;
  }

  private async withCache<T>(
    method: string,
    arg: string,
    fetcher: () => Promise<T | null>,
  ): Promise<T | null> {
    const key = `concordium:${CONCORDIUM_NETWORK}:${method}:${arg}`;
    try {
      const cached = await this.cacheService.get<T>(key);
      if (cached !== undefined && cached !== null) return cached;

      const fresh = await fetcher();
      if (fresh !== null) {
        // CacheService.set's ttl is milliseconds (cache-manager v5 convention).
        await this.cacheService.set(key, fresh, CACHE_TTL_SECONDS * 1000);
      }
      return fresh;
    } catch (err) {
      this.logger.debug(
        `Concordium ${method} failed for ${arg}: ${String(err)}`,
      );
      return null;
    }
  }
}
