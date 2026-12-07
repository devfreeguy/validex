import { Injectable } from '@nestjs/common';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { ConcordiumSdkLoader, ConcordiumSdk } from './concordium-sdk.loader';

type NodeClient = InstanceType<
  ConcordiumSdk['nodejs']['ConcordiumGRPCNodeClient']
>;

const REQUEST_TIMEOUT_MS = 15_000;

export type UpdateStatus = 'pending' | 'finalized' | 'failed';

export interface ModuleSchema {
  /** `versioned` bytes carry their own version number. */
  type: 'versioned' | 'unversioned';
  version?: number;
  base64: string;
}

/** Read-only testnet node access for the founder flow. */
@Injectable()
export class ConcordiumChainService {
  private client?: Promise<NodeClient>;
  private readonly schemas = new Map<string, ModuleSchema>();

  constructor(
    private readonly sdkLoader: ConcordiumSdkLoader,
    private readonly config: ConcordiumConfigService,
  ) {}

  /** The contract's own schema, which a wallet needs to sign a JSON parameter. */
  async getModuleSchema(moduleRef: string): Promise<ModuleSchema> {
    const known = this.schemas.get(moduleRef);
    if (known) return known;

    const { core } = await this.sdkLoader.load();
    const client = await this.getClient();
    const schema = await client.getEmbeddedSchema(
      core.ModuleReference.fromHexString(moduleRef),
    );
    if (!schema) throw new Error('The registry module has no embedded schema');

    const result: ModuleSchema = {
      type: schema.type,
      ...(schema.type === 'unversioned' ? { version: schema.version } : {}),
      base64: Buffer.from(schema.buffer).toString('base64'),
    };
    this.schemas.set(moduleRef, result);
    return result;
  }

  /** `pending` covers a transaction the node has not heard of yet. */
  async getUpdateStatus(txHash: string): Promise<UpdateStatus> {
    const { core } = await this.sdkLoader.load();
    const client = await this.getClient();
    try {
      const status = await client.getBlockItemStatus(
        core.TransactionHash.fromHexString(txHash),
      );
      if (status.status !== 'finalized') return 'pending';
      const { summary } = status.outcome;
      return summary !== null &&
        'transactionType' in summary &&
        summary.transactionType === 'update'
        ? 'finalized'
        : 'failed';
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code === 'NOT_FOUND') {
        return 'pending';
      }
      throw err;
    }
  }

  /** A client for a node that has been confirmed to be on testnet. */
  private getClient(): Promise<NodeClient> {
    this.client ??= this.connect().catch((err: unknown) => {
      this.client = undefined;
      throw err;
    });
    return this.client;
  }

  private async connect(): Promise<NodeClient> {
    const { core, nodejs } = await this.sdkLoader.load();
    const { host, port } = this.config.grpcEndpoint;
    const client = new nodejs.ConcordiumGRPCNodeClient(
      host,
      port,
      nodejs.credentials.createSsl(),
      { timeout: REQUEST_TIMEOUT_MS },
    );
    const { genesisBlock } = await client.getConsensusStatus();
    if (
      core.BlockHash.toHexString(genesisBlock) !==
      this.config.testnetGenesisHash
    ) {
      throw new Error('The configured Concordium node is not on testnet');
    }
    return client;
  }
}
