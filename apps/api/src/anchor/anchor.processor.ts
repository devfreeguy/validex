import { Logger, OnApplicationBootstrap } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { VALIDATION_QUEUE } from '@/queue/queue.constants';
import { ANCHOR_JOB_NAME, anchorData } from './anchor.constants';
import { AnchorService } from './anchor.service';
import { ReportAnchorRepository } from './report-anchor.repository';

/**
 * The only processor on the validation queue. It runs one job at a time, so
 * the anchor account's transactions are sent in nonce order. It is started by
 * hand so that nothing polls Redis while anchoring is disabled.
 */
@Processor(VALIDATION_QUEUE, { autorun: false })
export class AnchorProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(AnchorProcessor.name);

  constructor(
    private readonly config: ConcordiumConfigService,
    private readonly anchorService: AnchorService,
    private readonly repository: ReportAnchorRepository,
  ) {
    super();
  }

  onApplicationBootstrap(): void {
    if (!this.config.anchorEnabled) return;
    // run() resolves only when the worker closes.
    void this.worker.run().catch((err: Error) => {
      this.logger.error(`Anchor worker stopped: ${err.message}`);
    });
  }

  @OnWorkerEvent('error')
  onError(err: Error): void {
    this.logger.warn(`Anchor worker error: ${err.message}`);
  }

  async process(job: Job<{ analysisId: string }>): Promise<void> {
    if (job.name !== ANCHOR_JOB_NAME) return;

    const { analysisId } = job.data;
    const anchor = await this.repository.findByAnalysisId(analysisId);
    if (!anchor || anchor.status === 'finalized') return;

    try {
      let txHash = anchor.txHash;

      // A retry after submitting: only send again if the chain does not have
      // the earlier transaction, or rejected it.
      if (txHash) {
        const { status } = await this.anchorService.readTransaction(txHash);
        if (status === 'not_found' || status === 'rejected') txHash = null;
      }

      if (!txHash) {
        txHash = await this.anchorService.submit(
          anchorData(analysisId, anchor.reportHash),
        );
        await this.repository.markSubmitted(analysisId, txHash);
      }

      await this.anchorService.waitForFinalization(txHash);
      await this.repository.markFinalized(analysisId);
      this.logger.log(`Anchored ${analysisId} in ${txHash}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const attempt = job.attemptsMade + 1;
      this.logger.warn(
        `Anchor attempt ${attempt} for ${analysisId} failed: ${message}`,
      );
      if (attempt >= (job.opts.attempts ?? 1)) {
        await this.repository.markFailed(analysisId, message);
      }
      throw err;
    }
  }
}
