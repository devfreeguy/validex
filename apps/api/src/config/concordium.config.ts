import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const DEFAULT_CONCORDIUM_GRPC_ENDPOINT =
  'grpc.testnet.concordium.com:20000';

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

  explorerTxUrl(txHash: string): string {
    return EXPLORER_TX_URL_TEMPLATE.replace('{txHash}', txHash);
  }
}
