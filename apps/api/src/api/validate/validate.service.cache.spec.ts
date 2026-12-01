import {
  CompanyEntity,
  ValidationResult,
  ValidatorCategory,
  ValidatorStatus,
  ValidatorTier,
} from '@/analysis/analysis.types';
import { ConfidenceEngine } from '@/engine/confidence.engine';
import { EvidenceAggregator } from '@/engine/evidence.aggregator';
import { ScoreEngine } from '@/engine/score.engine';
import { BaseValidator } from '@/validators/base.validator';
import { ValidateService } from './validate.service';

// The repositories pull in the generated Prisma client; neither they nor
// entity resolution is under test here.
jest.mock('@/analysis/analysis.repository', () => ({
  AnalysisRepository: class AnalysisRepository {},
}));
jest.mock('@/analysis/comparison.repository', () => ({
  ComparisonRepository: class ComparisonRepository {},
}));
jest.mock('@/anchor/anchor.service', () => ({
  AnchorService: class AnchorService {},
}));
jest.mock('@/entity/entity-resolution.service', () => ({
  EntityResolutionService: class EntityResolutionService {},
}));

class StubValidator extends BaseValidator {
  readonly name: string;
  readonly category = ValidatorCategory.TRUST;
  readonly tier = ValidatorTier.QUICK;
  readonly weight = 1;
  readonly maxScore = 10;
  readonly execute: jest.Mock;

  constructor(
    readonly validatorId: string,
    readonly ttlSeconds: number,
    extra: Partial<ValidationResult> = {},
  ) {
    super();
    this.name = validatorId;
    this.execute = jest.fn(async () => ({
      ...this.unavailable({} as CompanyEntity, 'reason'),
      ...extra,
    }));
  }
}

describe('ValidateService validator caching', () => {
  const entity = { domain: 'example.com' } as CompanyEntity;
  const cache = {
    getValidatorResult: jest.fn(),
    setValidatorResult: jest.fn(),
  };
  const repository = { saveValidatorResults: jest.fn() };
  const service = new ValidateService(
    {} as never,
    {} as never,
    {} as never,
    repository as never,
    {} as never,
    new ScoreEngine(),
    new ConfidenceEngine(),
    new EvidenceAggregator(),
    {} as never,
    cache as never,
    {} as never,
  );
  // runValidators is private; it is the whole of the caching behaviour.
  const run = (validators: BaseValidator[]) =>
    (
      service as unknown as {
        runValidators: (
          e: CompanyEntity,
          v: BaseValidator[],
          refresh: boolean,
        ) => Promise<ValidationResult[]>;
      }
    ).runValidators(entity, validators, false);

  beforeEach(() => {
    jest.resetAllMocks();
    cache.getValidatorResult.mockResolvedValue(null);
  });

  it('uses the override when present, otherwise the validator TTL', async () => {
    await run([
      new StubValidator('plain', 86_400),
      new StubValidator('short', 21_600, { cacheTtlSeconds: 300 }),
    ]);

    expect(
      cache.setValidatorResult.mock.calls.map(([, id, , ttl]) => [id, ttl]),
    ).toEqual([
      ['plain', 86_400],
      ['short', 300],
    ]);
  });

  it('does not rewrite a cached result that has an override', async () => {
    const short = new StubValidator('short', 21_600, { cacheTtlSeconds: 300 });
    const plain = new StubValidator('plain', 86_400);
    cache.getValidatorResult.mockImplementation(
      async (_: string, id: string) => ({
        validatorId: id,
        status: ValidatorStatus.UNAVAILABLE,
        ...(id === 'short' ? { cacheTtlSeconds: 300 } : {}),
      }),
    );

    await run([short, plain]);

    expect(short.execute).not.toHaveBeenCalled();
    // The result without an override keeps the previous write-back behaviour.
    expect(cache.setValidatorResult.mock.calls.map(([, id]) => id)).toEqual([
      'plain',
    ]);
  });

  it('records the TTL actually used on the persisted rows', async () => {
    const validators = [
      new StubValidator('plain', 86_400),
      new StubValidator('short', 21_600, { cacheTtlSeconds: 300 }),
    ];
    const before = Date.now();

    await (
      service as unknown as {
        persistValidatorResults: (
          id: string,
          r: ValidationResult[],
          v: BaseValidator[],
        ) => Promise<void>;
      }
    ).persistValidatorResults('val_1', await run(validators), validators);

    const [rows] = repository.saveValidatorResults.mock.calls[0];
    expect(rows.map((r: { ttl: number }) => r.ttl)).toEqual([86_400, 300]);
    const lifetime = rows[1].cachedUntil.getTime() - before;
    expect(lifetime).toBeGreaterThanOrEqual(300_000);
    expect(lifetime).toBeLessThan(360_000);
  });
});
