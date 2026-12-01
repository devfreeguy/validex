import type { JobsOptions } from 'bullmq';

export const ANCHOR_JOB_NAME = 'anchor-report';

export const ANCHOR_NETWORK = 'testnet';

/** One attempt plus 3 retries, waiting 10 s, 20 s and 40 s. */
export const ANCHOR_JOB_OPTIONS: JobsOptions = {
  attempts: 4,
  backoff: { type: 'exponential', delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: 100,
};

export const FINALIZATION_TIMEOUT_MS = 60_000;

/** The exact string written on chain for a report. */
export function anchorData(analysisId: string, reportHash: string): string {
  return `validex:v1:${analysisId}:${reportHash}`;
}
