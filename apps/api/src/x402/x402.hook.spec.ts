import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ValidateController } from '@/api/validate/validate.controller';
import { ValidateService } from '@/api/validate/validate.service';
import { HealthController } from '@/health/health.controller';
import { AlgorandConfigService } from '@/config/algorand.config';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { registerX402Hook } from './x402.hook';
import { PROTECTED_ROUTES } from './x402.constants';
import { X402Service } from './x402.service';

// The real service pulls in the database, cache and AI layers. Only routing
// and the paywall are under test, so it is replaced with an empty class.
jest.mock('@/api/validate/validate.service', () => ({
  ValidateService: class ValidateService {},
}));

describe('x402 preHandler hook', () => {
  let app: NestFastifyApplication;

  const validateService = {
    validateTarget: jest.fn(),
    compare: jest.fn(),
    getAnalysis: jest.fn(),
    getComparison: jest.fn(),
    verifyReport: jest.fn(),
  };

  const x402Service = {
    buildPaymentRequirements: jest.fn(),
    buildPaymentRequiredResponse: jest.fn(),
    buildPaymentRequiredHeader: jest.fn(),
    selectRequirements: jest.fn(),
    verifyPayment: jest.fn(),
    settlePayment: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ValidateController, HealthController],
      providers: [
        { provide: ValidateService, useValue: validateService },
        {
          provide: AlgorandConfigService,
          useValue: { network: 'testnet', facilitatorUrl: 'http://test' },
        },
        { provide: ConcordiumConfigService, useValue: {} },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ trustProxy: true }),
    );
    app.setGlobalPrefix('v1', {
      exclude: [{ path: '', method: RequestMethod.GET }],
    });

    // Same order as main.ts: init first, then attach the hook.
    await app.init();
    const fastify = app.getHttpAdapter().getInstance();
    registerX402Hook(fastify, x402Service as unknown as X402Service);
    await fastify.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.resetAllMocks();
    x402Service.buildPaymentRequirements.mockResolvedValue({});
    x402Service.buildPaymentRequiredResponse.mockResolvedValue({
      x402Version: 2,
    });
    x402Service.buildPaymentRequiredHeader.mockReturnValue('encoded');
    x402Service.selectRequirements.mockImplementation(
      (_tier, _header, algorand) => Promise.resolve(algorand),
    );
    validateService.validateTarget.mockResolvedValue({});
    validateService.compare.mockResolvedValue({});
    validateService.getAnalysis.mockResolvedValue({ success: true });
    validateService.getComparison.mockResolvedValue({ success: true });
    validateService.verifyReport.mockResolvedValue({ success: true });
  });

  const post = (url: string, headers: Record<string, string> = {}) =>
    app.inject({
      method: 'POST',
      url,
      headers,
      payload: { target: 'example.com' },
    });

  const expectHandlersNotReached = () => {
    expect(validateService.validateTarget).not.toHaveBeenCalled();
    expect(validateService.compare).not.toHaveBeenCalled();
  };

  it.each(Object.entries(PROTECTED_ROUTES))(
    'requires payment for %s',
    async (routeKey, tier) => {
      const response = await post(routeKey.split(' ')[1]);

      expect(response.statusCode).toBe(402);
      expect(response.headers['payment-required']).toBe('encoded');
      expect(x402Service.buildPaymentRequirements).toHaveBeenCalledWith(tier);
      expectHandlersNotReached();
    },
  );

  it.each([
    '/v1/validate/%66ull',
    '/v1/validate/f%75ll',
    '/v1/%76alidate/full',
    '/v1/validate/full?x=1',
  ])('requires payment for the encoded or suffixed path %s', async (url) => {
    const response = await post(url);

    expect(response.statusCode).toBe(402);
    expect(x402Service.buildPaymentRequirements).toHaveBeenCalledWith('full');
    expectHandlersNotReached();
  });

  it.each([
    '/v1/validate/full;a=1',
    '/v1/validate/full/',
    '/v1/validate/FULL',
    '//v1/validate/full',
  ])('never serves %s without payment', async (url) => {
    const response = await post(url);

    expect([402, 404]).toContain(response.statusCode);
    expectHandlersNotReached();
  });

  it('reaches the handler on an encoded path once payment settles', async () => {
    x402Service.verifyPayment.mockResolvedValue({ valid: true });
    x402Service.settlePayment.mockResolvedValue({
      success: true,
      txId: 'tx-1',
    });

    const response = await post('/v1/validate/%66ull', {
      'payment-signature': 'signed',
    });

    expect(response.statusCode).toBe(201);
    expect(response.headers['x-payment-tx-id']).toBe('tx-1');
    expect(validateService.validateTarget).toHaveBeenCalledWith(
      'full',
      expect.anything(),
    );
  });

  it.each([
    '/v1/validate/val_abc',
    '/v1/validate/val_abc/verify',
    '/v1/validate/compare/cmp_abc',
    '/v1/health',
  ])('does not intercept GET %s', async (url) => {
    const response = await app.inject({ method: 'GET', url });

    expect(response.statusCode).toBe(200);
    expect(x402Service.buildPaymentRequirements).not.toHaveBeenCalled();
  });

  it('leaves unknown routes as a plain 404', async () => {
    const response = await post('/v1/unknown');

    expect(response.statusCode).toBe(404);
    expect(x402Service.buildPaymentRequirements).not.toHaveBeenCalled();
  });
});
