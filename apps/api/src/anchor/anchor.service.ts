import { readFile } from 'node:fs/promises';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type { AnalysisReport } from '@/analysis/report.types';
import { ConcordiumConfigService } from '@/config/concordium.config';
import {
  ConcordiumSdk,
  ConcordiumSdkLoader,
} from '@/providers/concordium/concordium-sdk.loader';
import { VALIDATION_QUEUE } from '@/queue/queue.constants';
import {
  ANCHOR_JOB_NAME,
  ANCHOR_JOB_OPTIONS,
  ANCHOR_NETWORK,
  FINALIZATION_TIMEOUT_MS,
  anchorData,
} from './anchor.constants';
import { hashReport } from './report-hash.util';
import { ReportAnchorRepository } from './report-anchor.repository';

type NodeClient = InstanceType<
  ConcordiumSdk['nodejs']['ConcordiumGRPCNodeClient']
>;
type FinalizedOutcome = Awaited<
  ReturnType<NodeClient['waitForTransactionFinalization']>
>;

export type ChainTransaction =
  | { status: 'not_found' }
  | { status: 'pending' }
  /** Finalized, but not a successful Register Data transaction. */
  | { status: 'rejected' }
  | {
      status: 'finalized';
      data: string;
      sender: string;
      finalizedAt: string;
    };

export interface VerifyResult {
  /** null until the anchor is finalized. */
  matches: boolean | null;
  status?: 'not_anchored' | 'pending' | 'submitted' | 'failed' | 'finalized';
  reportHash?: string;
  onChainData?: string | null;
  txHash?: string;
  explorerUrl?: string;
  /** Account that sent the transaction. */
  sender?: string | null;
  finalizedAt?: string | null;
}

const GRPC_TIMEOUT_MS = 90_000;

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isNotFound(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === 'NOT_FOUND';
}

/** The registered bytes of a successful Register Data outcome, as UTF-8. */
function registeredData(outcome: FinalizedOutcome): string | null {
  const summary = outcome.summary;
  // The SDK reports null for summaries it does not understand.
  return summary && 'dataRegistered' in summary
    ? Buffer.from(summary.dataRegistered.data, 'hex').toString('utf8')
    : null;
}

@Injectable()
export class AnchorService {
  private readonly logger = new Logger(AnchorService.name);
  private client?: Promise<NodeClient>;
  private anchorAddress?: Promise<string>;

  constructor(
    private readonly config: ConcordiumConfigService,
    private readonly sdkLoader: ConcordiumSdkLoader,
    private readonly repository: ReportAnchorRepository,
    @InjectQueue(VALIDATION_QUEUE) private readonly queue: Queue,
  ) {}

  /**
   * Records a pending anchor for a report that has just been stored and queues
   * the job. Returns the report with `meta.anchor` added; the argument is not
   * changed. Never throws: on failure the report is returned without it.
   */
  async anchorReport(report: AnalysisReport): Promise<AnalysisReport> {
    if (!this.config.anchorEnabled) return report;

    const { analysisId } = report.meta;
    let reportHash: string;
    try {
      reportHash = hashReport(report);
      await this.repository.createPending({
        analysisId,
        network: ANCHOR_NETWORK,
        reportHash,
      });
    } catch (err) {
      this.logger.error(
        `Could not record an anchor for ${analysisId}: ${errorMessage(err)}`,
      );
      return report;
    }

    // Not awaited: while Redis is unreachable, add() does not return.
    void this.enqueue(analysisId);

    return {
      ...report,
      meta: { ...report.meta, anchor: { status: 'pending', reportHash } },
    };
  }

  /** Merges the current anchor state into a stored report, at read time. */
  async withAnchorState(report: AnalysisReport): Promise<AnalysisReport> {
    if (!this.config.anchorEnabled) return report;

    try {
      const anchor = await this.repository.findByAnalysisId(
        report.meta.analysisId,
      );
      if (!anchor) return report;

      return {
        ...report,
        meta: {
          ...report.meta,
          anchor: {
            status: anchor.status,
            reportHash: anchor.reportHash,
            ...(anchor.txHash ? { txHash: anchor.txHash } : {}),
            ...(anchor.status === 'finalized' && anchor.txHash
              ? { explorerUrl: this.config.explorerTxUrl(anchor.txHash) }
              : {}),
          },
        },
      };
    } catch (err) {
      this.logger.warn(
        `Could not read the anchor for ${report.meta.analysisId}: ${errorMessage(err)}`,
      );
      return report;
    }
  }

  /**
   * Recomputes the stored report's hash and compares it with the data read
   * from chain. The stored anchor hash is deliberately not trusted here.
   */
  async verify(
    analysisId: string,
    storedReport: unknown,
  ): Promise<VerifyResult> {
    const anchor = await this.repository.findByAnalysisId(analysisId);
    if (!anchor) return { matches: null, status: 'not_anchored' };
    if (anchor.status !== 'finalized' || !anchor.txHash) {
      return { matches: null, status: anchor.status };
    }

    let transaction: ChainTransaction;
    try {
      transaction = await this.readTransaction(anchor.txHash);
    } catch (err) {
      this.logger.warn(
        `Could not read ${anchor.txHash} from Concordium: ${errorMessage(err)}`,
      );
      transaction = { status: 'not_found' };
    }
    // A finalized anchor the node cannot return proves nothing either way.
    if (
      transaction.status === 'not_found' ||
      transaction.status === 'pending'
    ) {
      throw new ServiceUnavailableException({
        success: false,
        error: 'Could not read the anchor from Concordium. Try again later.',
      });
    }

    // Only the anchor account's own transactions count. Without this, anyone
    // could register matching data from their own account.
    let anchorAddress: string;
    try {
      anchorAddress = await this.getAnchorAddress();
    } catch (err) {
      this.logger.error(errorMessage(err));
      throw new ServiceUnavailableException({
        success: false,
        error: 'The anchor account is not available. Try again later.',
      });
    }

    const reportHash = hashReport(storedReport);
    const finalized = transaction.status === 'finalized' ? transaction : null;

    return {
      matches:
        finalized !== null &&
        finalized.sender === anchorAddress &&
        finalized.data === anchorData(analysisId, reportHash),
      status: 'finalized',
      reportHash,
      onChainData: finalized?.data ?? null,
      txHash: anchor.txHash,
      explorerUrl: this.config.explorerTxUrl(anchor.txHash),
      sender: finalized?.sender ?? null,
      finalizedAt: finalized?.finalizedAt ?? null,
    };
  }

  /** Sends a Register Data transaction and returns its hash. */
  async submit(data: string): Promise<string> {
    const { core } = await this.sdkLoader.load();
    const client = await this.getClient();
    const wallet = await this.loadWallet(core);
    const sender = core.AccountAddress.fromBase58(wallet.address);
    const { nonce } = await client.getNextAccountNonce(sender);

    const transaction = core.Transaction.registerData({
      data: new core.DataBlob(new TextEncoder().encode(data).buffer),
    })
      .addMetadata({
        sender,
        nonce,
        expiry: core.TransactionExpiry.futureMinutes(5),
      })
      .build();
    const signed = await core.Transaction.signAndFinalize(
      transaction,
      wallet.signer,
    );
    const hash = await client.sendTransaction(signed);
    return core.TransactionHash.toHexString(hash);
  }

  /** Resolves once the transaction is finalized as a Register Data record. */
  async waitForFinalization(txHash: string): Promise<void> {
    const { core } = await this.sdkLoader.load();
    const client = await this.getClient();
    const outcome = await client.waitForTransactionFinalization(
      core.TransactionHash.fromHexString(txHash),
      FINALIZATION_TIMEOUT_MS,
    );
    if (registeredData(outcome) === null) {
      throw new Error(`Concordium rejected transaction ${txHash}`);
    }
  }

  async readTransaction(txHash: string): Promise<ChainTransaction> {
    const { core } = await this.sdkLoader.load();
    const client = await this.getClient();

    let status: Awaited<ReturnType<NodeClient['getBlockItemStatus']>>;
    try {
      status = await client.getBlockItemStatus(
        core.TransactionHash.fromHexString(txHash),
      );
    } catch (err) {
      if (isNotFound(err)) return { status: 'not_found' };
      throw err;
    }
    if (status.status !== 'finalized') return { status: 'pending' };

    const data = registeredData(status.outcome);
    if (data === null) return { status: 'rejected' };

    const sender =
      status.outcome.summary && 'sender' in status.outcome.summary
        ? core.AccountAddress.toBase58(status.outcome.summary.sender)
        : null;
    if (sender === null) return { status: 'rejected' };

    const block = await client.getBlockInfo(status.outcome.blockHash);
    return {
      status: 'finalized',
      data,
      sender,
      finalizedAt: block.blockSlotTime.toISOString(),
    };
  }

  private async enqueue(analysisId: string): Promise<void> {
    try {
      await this.queue.add(
        ANCHOR_JOB_NAME,
        { analysisId },
        { ...ANCHOR_JOB_OPTIONS, jobId: analysisId },
      );
    } catch (err) {
      const message = `Could not queue the anchor job: ${errorMessage(err)}`;
      this.logger.error(`${analysisId}: ${message}`);
      await this.repository
        .markFailed(analysisId, message)
        .catch(() => undefined);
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
      { timeout: GRPC_TIMEOUT_MS },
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

  /** The anchor account's address. Public, so it is kept after the first read. */
  private getAnchorAddress(): Promise<string> {
    this.anchorAddress ??= this.sdkLoader
      .load()
      .then(({ core }) => this.loadWallet(core))
      .then((wallet) => wallet.address)
      .catch((err: unknown) => {
        this.anchorAddress = undefined;
        throw err;
      });
    return this.anchorAddress;
  }

  /**
   * Read on each use, so the keys are not held between jobs. Errors are
   * replaced: a parser message can quote the file, and these are logged and
   * stored.
   */
  private async loadWallet(core: ConcordiumSdk['core']) {
    try {
      const wallet = core.parseWallet(
        await readFile(this.config.anchorKeyPath, 'utf8'),
      );
      return {
        address: wallet.value.address,
        signer: core.buildAccountSigner(wallet),
      };
    } catch {
      throw new Error('Could not load the Concordium anchor key file');
    }
  }
}
