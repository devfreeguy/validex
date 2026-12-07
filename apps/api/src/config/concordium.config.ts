import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const DEFAULT_CONCORDIUM_GRPC_ENDPOINT =
  'grpc.testnet.concordium.com:20000';

export const DEFAULT_CONCORDIUM_REGISTRY_URL =
  'https://agent-registry-mcp.concordium.com';
export const DEFAULT_CONCORDIUM_INDEXER_URL =
  'https://agent-registry-indexer.concordium.com';

/**
 * Validex's own testnet agent. Public values, written here by the PRD-01
 * registration; the card hash must equal the SHA-256 of the served card.
 */
export const DEFAULT_VALIDEX_AGENT_BADGE = 'JyP9WqB42dAnexAd7SZxc';
export const DEFAULT_VALIDEX_AGENT_CARD_SHA256 =
  'b75f75e73ba96084e03420a8ecec9b181763f1dfd989a23302a78f595e89529c';

/** Concordium testnet in CAIP-2 form. Payments exist on testnet only. */
export const CONCORDIUM_TESTNET_CAIP2 = 'ccd:4221332d34e1694168c2a0c0b3fd0f27';

/** Fixed test rate: 100 CCD per US dollar, so a $0.05 check costs 5 CCD. */
export const DEFAULT_CONCORDIUM_CCD_PER_USD = '100';

/** Anchoring refuses to send to any chain with a different genesis block. */
const TESTNET_GENESIS_HASH =
  '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';

const EXPLORER_TX_URL_TEMPLATE =
  'https://ccdexplorer.io/testnet/transaction/{txHash}';

/**
 * Single source of truth for Concordium testnet settings. Nothing outside
 * this service should read the CONCORDIUM_ env vars.
 */
@Injectable()
export class ConcordiumConfigService {
  readonly testnetGenesisHash = TESTNET_GENESIS_HASH;

  constructor(private readonly configService: ConfigService) {}

  get anchorEnabled(): boolean {
    return (
      String(this.configService.get('CONCORDIUM_ANCHOR_ENABLED')) === 'true'
    );
  }

  readonly paymentNetwork = CONCORDIUM_TESTNET_CAIP2;
  readonly paymentAsset = 'CCD';

  /** Never true on mainnet, whatever the flag says. */
  get paymentsEnabled(): boolean {
    return (
      String(this.configService.get('CONCORDIUM_PAYMENTS_ENABLED')) ===
        'true' && this.configService.get('NETWORK') === 'testnet'
    );
  }

  get payToAddress(): string {
    return this.configService.get<string>('CONCORDIUM_PAYTO_ADDRESS', '');
  }

  get facilitatorUrl(): string {
    return this.configService.get<string>('CONCORDIUM_FACILITATOR_URL', '');
  }

  get ccdPerUsd(): string {
    return (
      this.configService.get<string>('CONCORDIUM_CCD_PER_USD') ||
      DEFAULT_CONCORDIUM_CCD_PER_USD
    );
  }

  /** Path to the anchor signer's exported account key file. */
  get anchorKeyPath(): string {
    return this.configService.get<string>('CONCORDIUM_ANCHOR_KEY_PATH', '');
  }

  get grpcEndpoint(): { host: string; port: number } {
    const endpoint =
      this.configService.get<string>('CONCORDIUM_GRPC_ENDPOINT') ||
      DEFAULT_CONCORDIUM_GRPC_ENDPOINT;
    const separator = endpoint.lastIndexOf(':');
    return {
      host: endpoint.slice(0, separator),
      port: Number(endpoint.slice(separator + 1)),
    };
  }

  get registryUrl(): string {
    return (
      this.configService.get<string>('CONCORDIUM_REGISTRY_URL') ||
      DEFAULT_CONCORDIUM_REGISTRY_URL
    );
  }

  get indexerUrl(): string {
    return (
      this.configService.get<string>('CONCORDIUM_INDEXER_URL') ||
      DEFAULT_CONCORDIUM_INDEXER_URL
    );
  }

  /** Empty until Validex is registered. */
  get agentBadge(): string {
    return (
      this.configService.get<string>('VALIDEX_AGENT_BADGE') ||
      DEFAULT_VALIDEX_AGENT_BADGE
    );
  }

  get agentCardSha256(): string {
    return (
      this.configService.get<string>('VALIDEX_AGENT_CARD_SHA256') ||
      DEFAULT_VALIDEX_AGENT_CARD_SHA256
    );
  }

  /** Public, human-checkable verdict on Validex's badge, or null. */
  get agentBadgeCheckUrl(): string | null {
    return this.agentBadge
      ? `${this.registryUrl}/v1/check-badge/${encodeURIComponent(this.agentBadge)}?network=testnet`
      : null;
  }

  explorerTxUrl(txHash: string): string {
    return EXPLORER_TX_URL_TEMPLATE.replace('{txHash}', txHash);
  }
}
