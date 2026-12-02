import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  AnalysisStatus,
  ValidatorCategory,
  ValidatorStatus,
  ValidatorTier,
} from '@/analysis/analysis.types';
import type { AnalysisReport } from '@/analysis/report.types';
import { ValidateService } from '@/api/validate/validate.service';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { ConfidenceEngine } from '@/engine/confidence.engine';
import { EvidenceAggregator } from '@/engine/evidence.aggregator';
import { ScoreEngine } from '@/engine/score.engine';
import type { ConcordiumSdkLoader } from '@/providers/concordium/concordium-sdk.loader';
import { BaseValidator } from '@/validators/base.validator';
import { ANCHOR_JOB_NAME, ANCHOR_JOB_OPTIONS } from './anchor.constants';
import { AnchorProcessor } from './anchor.processor';
import { AnchorService } from './anchor.service';
import { hashReport } from './report-hash.util';

// These pull in the generated Prisma client or ESM-only packages. Each is
// replaced by an in-memory stand-in below.
jest.mock('@/analysis/analysis.repository', () => ({
  AnalysisRepository: class AnalysisRepository {},
}));
jest.mock('@/analysis/comparison.repository', () => ({
  ComparisonRepository: class ComparisonRepository {},
}));
jest.mock('@/entity/entity-resolution.service', () => ({
  EntityResolutionService: class EntityResolutionService {},
}));
jest.mock('./report-anchor.repository', () => ({
  ReportAnchorRepository: class ReportAnchorRepository {},
}));
jest.mock('@/api/validate/cuid.loader', () => {
  let next = 0;
  return {
    loadCuid2: async () => ({ createId: () => `id${++next}` }),
  };
});

const GENESIS =
  '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796';
const BLOCK_TIME = '2026-12-01T10:00:00.000Z';
const ANCHOR_ACCOUNT = 'anchor-account';

/** Stands in for a testnet node and the parts of the SDK that are used. */
function fakeConcordium() {
  const chain = new Map<
    string,
    { status: string; data: string | null; sender?: string }
  >();
  const node = {
    genesis: GENESIS,
    getConsensusStatus: jest.fn(async () => ({ genesisBlock: node.genesis })),
    getNextAccountNonce: jest.fn(async () => ({ nonce: 7 })),
    sendTransaction: jest.fn(async (tx: { data: Uint8Array }) => {
      const hash = `tx${chain.size + 1}`;
      chain.set(hash, {
        status: 'finalized',
        data: Buffer.from(tx.data).toString('hex'),
        sender: ANCHOR_ACCOUNT,
      });
      return hash;
    }),
    getBlockItemStatus: jest.fn(async (hash: string) => {
      const tx = chain.get(hash);
      if (!tx) throw Object.assign(new Error('missing'), { code: 'NOT_FOUND' });
      const summary =
        tx.data === null
          ? { transactionType: 'failed' }
          : {
              dataRegistered: { data: tx.data },
              sender: tx.sender ?? ANCHOR_ACCOUNT,
            };
      return { status: tx.status, outcome: { blockHash: 'block', summary } };
    }),
    waitForTransactionFinalization: jest.fn(async (hash: string) => {
      return (await node.getBlockItemStatus(hash)).outcome;
    }),
    getBlockInfo: jest.fn(async () => ({
      blockSlotTime: new Date(BLOCK_TIME),
    })),
  };
  const core = {
    parseWallet: jest.fn((text: string) => JSON.parse(text)),
    buildAccountSigner: jest.fn(() => 'signer'),
    AccountAddress: {
      fromBase58: (address: string) => address,
      toBase58: (address: string) => address,
    },
    DataBlob: class {
      constructor(readonly bytes: ArrayBuffer) {}
    },
    TransactionExpiry: { futureMinutes: () => 'expiry' },
    Transaction: {
      registerData: ({ data }: { data: { bytes: ArrayBuffer } }) => ({
        addMetadata: () => ({
          build: () => ({ data: new Uint8Array(data.bytes) }),
        }),
      }),
      signAndFinalize: jest.fn(async (tx: unknown) => tx),
    },
    TransactionHash: {
      toHexString: (hash: string) => hash,
      fromHexString: (hex: string) => hex,
    },
    BlockHash: { toHexString: (hash: string) => hash },
  };
  const nodejs = {
    ConcordiumGRPCNodeClient: jest.fn(() => node),
    credentials: { createSsl: () => 'ssl' },
  };
  const loader = { load: jest.fn(async () => ({ core, nodejs })) };
  return { chain, node, core, nodejs, loader };
}

interface AnchorRow {
  analysisId: string;
  network: string;
  reportHash: string;
  txHash: string | null;
  status: string;
  errorMessage: string | null;
}

class MemoryAnchors {
  readonly rows = new Map<string, AnchorRow>();

  createPending = jest.fn(
    async (data: {
      analysisId: string;
      network: string;
      reportHash: string;
    }) => {
      const row = {
        ...data,
        txHash: null,
        status: 'pending',
        errorMessage: null,
      };
      this.rows.set(data.analysisId, row);
      return row;
    },
  );

  findByAnalysisId = jest.fn(async (id: string) => {
    const row = this.rows.get(id);
    return row ? { ...row } : null;
  });

  markSubmitted = jest.fn(async (id: string, txHash: string) => {
    Object.assign(this.rows.get(id)!, { status: 'submitted', txHash });
  });

  markFinalized = jest.fn(async (id: string) => {
    Object.assign(this.rows.get(id)!, {
      status: 'finalized',
      errorMessage: null,
    });
  });

  markFailed = jest.fn(async (id: string, errorMessage: string) => {
    Object.assign(this.rows.get(id)!, { status: 'failed', errorMessage });
  });
}

class StubValidator extends BaseValidator {
  readonly validatorId = 'https';
  readonly name = 'https';
  readonly category = ValidatorCategory.TRUST;
  readonly tier = ValidatorTier.QUICK;
  readonly weight = 1;
  readonly maxScore = 10;
  readonly ttlSeconds = 60;
  async execute() {
    return {
      ...this.unavailable({ domain: 'example.com' } as never, 'reason'),
      status: ValidatorStatus.SUCCESS,
      score: 10,
      confidence: 90.5,
    };
  }
}

describe('Concordium report anchoring', () => {
  const dir = mkdtempSync(join(tmpdir(), 'validex-anchor-'));
  const keyPath = join(dir, 'anchor.export');
  writeFileSync(
    keyPath,
    JSON.stringify({ value: { address: ANCHOR_ACCOUNT } }),
  );
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  function setup(env: Record<string, unknown> = {}) {
    const values: Record<string, unknown> = {
      CONCORDIUM_ANCHOR_ENABLED: true,
      CONCORDIUM_ANCHOR_KEY_PATH: keyPath,
      ...env,
    };
    const configService = {
      get: (key: string, fallback?: unknown) => values[key] ?? fallback,
    };
    const config = new ConcordiumConfigService(configService as never);
    const sdk = fakeConcordium();
    const anchors = new MemoryAnchors();
    const queue = { add: jest.fn(async () => undefined) };
    const service = new AnchorService(
      config,
      sdk.loader as unknown as ConcordiumSdkLoader,
      anchors as never,
      queue as never,
    );
    const processor = new AnchorProcessor(config, service, anchors as never);

    const analyses = new Map<string, Record<string, unknown>>();
    const analysisRepository = {
      create: async (data: { analysisId: string }) => {
        analyses.set(data.analysisId, { ...data });
      },
      update: async (id: string, data: Record<string, unknown>) => {
        // Stored as JSON, like the database column.
        Object.assign(analyses.get(id)!, JSON.parse(JSON.stringify(data)));
      },
      findByAnalysisId: async (id: string) => analyses.get(id) ?? null,
      saveValidatorResults: jest.fn(),
    };
    const validate = new ValidateService(
      { get: () => '1.0.0' } as never,
      { resolve: async () => ({ domain: 'example.com' }) } as never,
      { getByCategories: () => [new StubValidator()] } as never,
      analysisRepository as never,
      {} as never,
      new ScoreEngine(),
      new ConfidenceEngine(),
      new EvidenceAggregator(),
      {} as never,
      {
        getValidatorResult: async () => null,
        setValidatorResult: async () => undefined,
      } as never,
      service,
    );

    const run = () =>
      validate.validateTarget('trust', { target: 'example.com' });
    const job = (analysisId: string, attemptsMade = 0) =>
      ({
        name: ANCHOR_JOB_NAME,
        data: { analysisId },
        attemptsMade,
        opts: ANCHOR_JOB_OPTIONS,
      }) as unknown as Job<{ analysisId: string }>;
    const read = async (id: string) =>
      (await validate.getAnalysis(id)).data as AnalysisReport;

    return {
      sdk,
      anchors,
      queue,
      service,
      processor,
      analyses,
      validate,
      run,
      job,
      read,
    };
  }

  /** Runs one analysis and its anchor job to completion. */
  async function anchored() {
    const context = setup();
    const report = await context.run();
    const id = report.meta.analysisId;
    await context.processor.process(context.job(id));
    return { ...context, report, id };
  }

  describe('after an analysis', () => {
    it('returns a pending anchor and queues one job with retries', async () => {
      const { run, queue, anchors, analyses, sdk } = setup();

      const report = await run();
      const id = report.meta.analysisId;
      const stored = analyses.get(id)!.result as AnalysisReport;

      expect(report.meta.anchor).toEqual({
        status: 'pending',
        reportHash: hashReport(stored),
      });
      expect(stored.meta.anchor).toBeUndefined();
      expect(anchors.rows.get(id)).toMatchObject({
        status: 'pending',
        network: 'testnet',
        txHash: null,
      });
      expect(queue.add).toHaveBeenCalledWith(
        ANCHOR_JOB_NAME,
        { analysisId: id },
        expect.objectContaining({
          attempts: 4,
          backoff: { type: 'exponential', delay: 10_000 },
          jobId: id,
        }),
      );
      // Nothing touches the chain during the request.
      expect(sdk.loader.load).not.toHaveBeenCalled();
    });

    it('does not wait for a queue that never answers', async () => {
      const { run, queue } = setup();
      queue.add.mockReturnValue(new Promise<undefined>(() => undefined));

      await expect(run()).resolves.toMatchObject({
        meta: { anchor: { status: 'pending' } },
      });
    });

    it('marks the anchor failed when the job cannot be queued', async () => {
      const { run, queue, anchors, read } = setup();
      queue.add.mockRejectedValue(new Error('redis down'));

      const report = await run();
      await new Promise(setImmediate);

      const id = report.meta.analysisId;
      expect(anchors.rows.get(id)!.status).toBe('failed');
      expect((await read(id)).meta.anchor!.status).toBe('failed');
    });

    it('still returns the report when the anchor cannot be recorded', async () => {
      const { run, queue, anchors, analyses } = setup();
      anchors.createPending.mockRejectedValue(new Error('no table'));

      const report = await run();

      expect(report.meta.anchor).toBeUndefined();
      expect(analyses.get(report.meta.analysisId)!.status).toBe(
        AnalysisStatus.COMPLETED,
      );
      expect(queue.add).not.toHaveBeenCalled();
    });
  });

  describe('anchor job', () => {
    it('registers the report hash and finalizes', async () => {
      const { id, report, anchors, sdk, read } = await anchored();
      const { reportHash } = report.meta.anchor!;

      expect(anchors.rows.get(id)).toMatchObject({
        status: 'finalized',
        txHash: 'tx1',
      });
      expect(
        Buffer.from(sdk.chain.get('tx1')!.data!, 'hex').toString('utf8'),
      ).toBe(`validex:v1:${id}:${reportHash}`);
      expect((await read(id)).meta.anchor).toEqual({
        status: 'finalized',
        reportHash,
        txHash: 'tx1',
        explorerUrl: 'https://ccdexplorer.io/testnet/transaction/tx1',
      });
    });

    it('leaves the report retrievable, with status failed, after the last retry', async () => {
      const { run, processor, job, sdk, anchors, read } = setup();
      sdk.node.sendTransaction.mockRejectedValue(new Error('no funds'));
      const report = await run();
      const id = report.meta.analysisId;

      for (const attemptsMade of [0, 1, 2]) {
        await expect(processor.process(job(id, attemptsMade))).rejects.toThrow(
          'no funds',
        );
        expect(anchors.rows.get(id)!.status).toBe('pending');
      }
      await expect(processor.process(job(id, 3))).rejects.toThrow('no funds');

      expect(anchors.rows.get(id)).toMatchObject({
        status: 'failed',
        errorMessage: 'no funds',
      });
      const stored = await read(id);
      expect(stored.summary).toEqual(report.summary);
      expect(stored.meta.anchor).toEqual({
        status: 'failed',
        reportHash: report.meta.anchor!.reportHash,
      });
    });

    it('does not send twice when a retry finds the transaction', async () => {
      const { run, processor, job, sdk, anchors } = setup();
      sdk.node.waitForTransactionFinalization.mockRejectedValueOnce(
        new Error('Function timed out.'),
      );
      const id = (await run()).meta.analysisId;

      await expect(processor.process(job(id))).rejects.toThrow('timed out');
      expect(anchors.rows.get(id)!.status).toBe('submitted');
      await processor.process(job(id, 1));

      expect(sdk.node.sendTransaction).toHaveBeenCalledTimes(1);
      expect(anchors.rows.get(id)!.status).toBe('finalized');
    });

    it.each(['unknown', 'rejected'])(
      'sends again when the earlier transaction is %s',
      async (kind) => {
        const { run, processor, job, sdk, anchors } = setup();
        const id = (await run()).meta.analysisId;
        if (kind === 'rejected') {
          sdk.chain.set('old', { status: 'finalized', data: null });
        }
        await anchors.markSubmitted(id, 'old');

        await processor.process(job(id, 1));

        expect(sdk.node.sendTransaction).toHaveBeenCalledTimes(1);
        expect(anchors.rows.get(id)!.txHash).not.toBe('old');
        expect(anchors.rows.get(id)!.status).toBe('finalized');
      },
    );

    it('ignores finalized anchors and other jobs', async () => {
      const { id, processor, job, sdk } = await anchored();

      await processor.process(job(id));
      await processor.process({ name: 'other', data: {} } as never);

      expect(sdk.node.sendTransaction).toHaveBeenCalledTimes(1);
    });

    it('refuses a node that is not on testnet', async () => {
      const { run, processor, job, sdk } = setup();
      sdk.node.genesis = 'ff'.repeat(32);
      const id = (await run()).meta.analysisId;

      await expect(processor.process(job(id))).rejects.toThrow(
        'not on testnet',
      );
      expect(sdk.node.sendTransaction).not.toHaveBeenCalled();
    });

    it('never puts key file contents in the error', async () => {
      const bad = join(dir, 'bad.export');
      writeFileSync(bad, 'SECRET-SIGN-KEY');
      const { service } = setup({ CONCORDIUM_ANCHOR_KEY_PATH: bad });

      await expect(service.submit('data')).rejects.toThrow(
        new Error('Could not load the Concordium anchor key file'),
      );
    });

    it('uses the configured gRPC endpoint', async () => {
      const { service, sdk } = setup({
        CONCORDIUM_GRPC_ENDPOINT: 'node.example:1234',
      });

      await service.submit('data');

      expect(sdk.nodejs.ConcordiumGRPCNodeClient).toHaveBeenCalledWith(
        'node.example',
        1234,
        'ssl',
        expect.anything(),
      );
    });
  });

  describe('verify', () => {
    it('matches an untouched report', async () => {
      const { id, report, validate } = await anchored();
      const { reportHash } = report.meta.anchor!;

      await expect(validate.verifyReport(id)).resolves.toEqual({
        success: true,
        data: {
          matches: true,
          status: 'finalized',
          reportHash,
          onChainData: `validex:v1:${id}:${reportHash}`,
          txHash: 'tx1',
          explorerUrl: 'https://ccdexplorer.io/testnet/transaction/tx1',
          sender: ANCHOR_ACCOUNT,
          finalizedAt: BLOCK_TIME,
        },
      });
    });

    it('does not match a report altered after anchoring', async () => {
      const { id, validate, analyses, anchors } = await anchored();
      const stored = analyses.get(id)!.result as AnalysisReport;
      expect(stored.summary.score).not.toBe(1);
      stored.summary.score = 1;
      // Rewriting the stored hash too must not help.
      anchors.rows.get(id)!.reportHash = hashReport(stored);

      const { data } = await validate.verifyReport(id);

      expect(data.matches).toBe(false);
      expect(data.reportHash).toBe(hashReport(stored));
      expect(data.onChainData).not.toContain(data.reportHash);
    });

    it('does not match correct data sent from another account', async () => {
      const { id, validate, sdk, report } = await anchored();
      expect(sdk.chain.get('tx1')!.sender).toBe(ANCHOR_ACCOUNT);
      sdk.chain.get('tx1')!.sender = 'someone-else';

      const { data } = await validate.verifyReport(id);

      expect(data.matches).toBe(false);
      expect(data.sender).toBe('someone-else');
      expect(data.onChainData).toBe(
        `validex:v1:${id}:${report.meta.anchor!.reportHash}`,
      );
    });

    it('answers 503 when the anchor account cannot be determined', async () => {
      const { id, validate, sdk } = await anchored();
      sdk.core.parseWallet.mockImplementation(() => {
        throw new Error('bad file');
      });

      await expect(validate.verifyReport(id)).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('does not match a transaction anchoring another analysis', async () => {
      const { id, validate, sdk, report } = await anchored();
      sdk.chain.get('tx1')!.data = Buffer.from(
        `validex:v1:val_other:${report.meta.anchor!.reportHash}`,
      ).toString('hex');

      expect((await validate.verifyReport(id)).data.matches).toBe(false);
    });

    it('reports an unfinished anchor without reading the chain', async () => {
      const { run, validate, sdk } = setup();
      const id = (await run()).meta.analysisId;

      await expect(validate.verifyReport(id)).resolves.toEqual({
        success: true,
        data: { matches: null, status: 'pending' },
      });
      expect(sdk.loader.load).not.toHaveBeenCalled();
    });

    it('reports an analysis that was never anchored', async () => {
      const { run, validate, anchors } = setup();
      const id = (await run()).meta.analysisId;
      anchors.rows.clear();

      expect((await validate.verifyReport(id)).data).toEqual({
        matches: null,
        status: 'not_anchored',
      });
    });

    it('answers 503, not false, when the chain cannot be read', async () => {
      const { id, validate, sdk } = await anchored();
      sdk.node.getBlockItemStatus.mockRejectedValue(new Error('429'));

      await expect(validate.verifyReport(id)).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('answers 404 for an unknown analysis', async () => {
      await expect(setup().validate.verifyReport('val_none')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('disabled', () => {
    it('queues nothing and omits meta.anchor', async () => {
      const { run, read, queue, anchors, sdk } = setup({
        CONCORDIUM_ANCHOR_ENABLED: false,
      });

      const report = await run();
      const stored = await read(report.meta.analysisId);

      expect(report.meta).not.toHaveProperty('anchor');
      expect(stored.meta).not.toHaveProperty('anchor');
      expect(queue.add).not.toHaveBeenCalled();
      expect(anchors.createPending).not.toHaveBeenCalled();
      expect(anchors.findByAnalysisId).not.toHaveBeenCalled();
      expect(sdk.loader.load).not.toHaveBeenCalled();
    });

    it('does not start the worker', () => {
      const { processor } = setup({ CONCORDIUM_ANCHOR_ENABLED: false });
      // `worker` throws until Nest creates it, so reaching it would fail.
      expect(() => processor.onApplicationBootstrap()).not.toThrow();
    });
  });
});
