import { createHash } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import axios from 'axios';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { ConcordiumChainService } from '@/providers/concordium/concordium-chain.service';
import {
  ConcordiumMcpClient,
  McpError,
} from '@/providers/concordium/concordium-mcp.client';
import { CONCORDIUM_NETWORK } from '@/providers/concordium/concordium.constants';
import { safeFetch, SafeFetchError } from '@/providers/http/safe-fetch';
import {
  AgentCardDto,
  BadgeDto,
  CardCheckDto,
  RegisterPayloadDto,
  SetUriPayloadDto,
} from './dto/founder.dto';

const INDEXER_ATTEMPTS = 6;
const INDEXER_DELAY_MS = 4_000;

export interface CardCheck {
  match: boolean;
  servedSha256: string | null;
  message: string;
}

interface IndexedAgent {
  token_id: number;
  agent_uri: string | null;
  metadata_hash_hex: string | null;
  status: string;
}

function slug(value: string, index: number): string {
  const id = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return id || `skill-${index + 1}`;
}

/**
 * Prepares what a founder needs to register an agent: card, hosting check and
 * unsigned contract calls. It never receives a key or a signed transaction.
 */
@Injectable()
export class FounderService {
  private readonly logger = new Logger(FounderService.name);
  /** Replaced in tests. */
  fetchCard = safeFetch;
  indexerDelayMs = INDEXER_DELAY_MS;

  constructor(
    private readonly mcp: ConcordiumMcpClient,
    private readonly chain: ConcordiumChainService,
    private readonly config: ConcordiumConfigService,
  ) {}

  async buildAgentCard(dto: AgentCardDto) {
    const services = Object.fromEntries(
      Object.entries(dto.services ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
    const built = await this.tool('build_agent_card', {
      name: dto.name,
      description: dto.description,
      agent_uri: dto.agentUri,
      owner_account: dto.account,
      skills: dto.skills.map((skill, index) => ({
        id: slug(skill.name, index),
        name: skill.name,
        description: skill.description,
        tags: [],
      })),
      ...(Object.keys(services).length ? { services } : {}),
    });
    const card = built.agent_card_json;
    const hash = built.metadata_hash_hex;
    if (
      typeof card !== 'string' ||
      createHash('sha256').update(card, 'utf8').digest('hex') !== hash
    ) {
      throw new BadGatewayException(
        'The registry returned a card that does not match its hash.',
      );
    }
    return built;
  }

  async checkCard(dto: CardCheckDto): Promise<CardCheck> {
    let response: Awaited<ReturnType<typeof safeFetch>>;
    try {
      response = await this.fetchCard(dto.url);
    } catch (err) {
      if (!(err instanceof SafeFetchError)) throw err;
      return { match: false, servedSha256: null, message: err.message };
    }
    if (response.status !== 200) {
      return {
        match: false,
        servedSha256: null,
        message: `The URL answered HTTP ${response.status}. Upload the card to this exact URL.`,
      };
    }
    const servedSha256 = createHash('sha256')
      .update(response.body)
      .digest('hex');
    const match = servedSha256 === dto.expectedHashHex;
    return {
      match,
      servedSha256,
      message: match
        ? 'The hosted card matches.'
        : 'The hosted file is different. The usual cause is that it was reformatted or edited: upload the downloaded file unchanged.',
    };
  }

  async buildRegister(dto: RegisterPayloadDto) {
    const built = await this.tool('build_register', {
      sender: dto.account,
      agent_uri: dto.agentUri,
      metadata_hash_hex: dto.metadataHashHex,
    });
    return this.withSchema(built);
  }

  async buildSetUri(dto: SetUriPayloadDto) {
    const built = await this.tool('build_set_agent_uri', {
      token_id: dto.tokenId,
      sender: dto.account,
      agent_uri: dto.agentUri,
      metadata_hash_hex: dto.metadataHashHex,
    });
    return this.withSchema(built);
  }

  async getBadge(dto: BadgeDto) {
    const tokenId = await this.findTokenId(dto);
    const info = await this.tool('contract_info', {});
    const contract = info.cis8004_contract as {
      index: number;
      subindex: number;
    };
    const address = await this.tool('token_address', {
      contract_index: contract.index,
      contract_subindex: contract.subindex,
      token_id: tokenId,
    });
    const badge = String(address.token_address);
    const json = await this.tool('get_badge_json', { token_address: badge });
    return {
      ...json,
      tokenId,
      badge,
      badgeCheckUrl: `${this.config.registryUrl}/v1/check-badge/${encodeURIComponent(badge)}?network=${CONCORDIUM_NETWORK}`,
    };
  }

  async getTransaction(txHash: string) {
    if (!/^[0-9a-f]{64}$/.test(txHash)) {
      throw new BadRequestException('Not a transaction hash.');
    }
    try {
      return { status: await this.chain.getUpdateStatus(txHash) };
    } catch (err) {
      this.logger.warn(`Could not read ${txHash}: ${String(err)}`);
      throw new BadGatewayException(
        'The Concordium node could not be reached.',
      );
    }
  }

  /** The indexer can trail finalization by a few seconds, so it is retried. */
  private async findTokenId(dto: BadgeDto): Promise<number> {
    for (let attempt = 0; attempt < INDEXER_ATTEMPTS; attempt++) {
      if (attempt > 0) {
        await new Promise((resolve) =>
          setTimeout(resolve, this.indexerDelayMs),
        );
      }
      try {
        const { data } = await axios.get<{
          network?: string;
          agents?: IndexedAgent[];
        }>(`${this.config.indexerUrl}/agents`, {
          params: {
            network: CONCORDIUM_NETWORK,
            owner: dto.account,
            limit: 500,
          },
          timeout: 8_000,
        });
        if (data.network !== CONCORDIUM_NETWORK) continue;
        const found = (data.agents ?? [])
          .filter(
            (agent) =>
              agent.status === 'Active' &&
              agent.agent_uri === dto.agentUri &&
              agent.metadata_hash_hex === dto.metadataHashHex,
          )
          .sort((a, b) => b.token_id - a.token_id)[0];
        if (found) return found.token_id;
      } catch (err) {
        this.logger.debug(`Indexer lookup failed: ${String(err)}`);
      }
    }
    throw new NotFoundException(
      'The new agent is not indexed yet. Wait a minute and try again.',
    );
  }

  /** Adds the on-chain schema, so a browser wallet can sign parameter_json. */
  private async withSchema(built: Record<string, unknown>) {
    const info = await this.tool('contract_info', {});
    try {
      const schema = await this.chain.getModuleSchema(
        String(info.cis8004_module_ref),
      );
      return { ...built, schema };
    } catch (err) {
      this.logger.warn(`Could not read the registry schema: ${String(err)}`);
      throw new BadGatewayException(
        'The Concordium node could not be reached.',
      );
    }
  }

  private async tool(name: string, args: Record<string, unknown>) {
    try {
      return await this.mcp.call(name, args);
    } catch (err) {
      if (!(err instanceof McpError)) throw err;
      throw new BadGatewayException(err.message);
    }
  }
}
