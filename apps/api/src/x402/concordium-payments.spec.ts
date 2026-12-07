import { ConfigService } from '@nestjs/config';
import { ExactConcordiumScheme } from '@x402/concordium/exact/server';
import { encodePaymentSignatureHeader } from '@x402/core/http';
import { x402ResourceServer } from '@x402/core/server';
import type { PaymentPayload, PaymentRequirements } from '@x402/core/types';
import { AlgorandConfigService } from '@/config/algorand.config';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { ConcordiumPaymentsService } from './concordium-payments.service';
import { X402Service } from './x402.service';

// The real scheme pulls in ESM only Algorand code that Jest cannot load.
jest.mock('@x402/avm/exact/server', () => ({
  ExactAvmScheme: class ExactAvmScheme {},
}));

const ALGORAND = 'algorand:SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=';
const CCD = 'ccd:4221332d34e1694168c2a0c0b3fd0f27';
const PAY_TO = '3cHh9kain97a1MHQE7PAbxy53okgi8aSsqubgWwNSTkACFYKL9';
const SPONSOR = '38bEAr1pVJKgekDtkHiMSfzRSEfY6c7WPdZNSsvWeajPPoETTE';

const algorandOffer: PaymentRequirements = {
  scheme: 'exact',
  network: ALGORAND,
  amount: '50000',
  asset: '10458941',
  payTo: 'ALGOPAYTO',
  maxTimeoutSeconds: 300,
  extra: {},
};

function facilitator(network: string, extra: Record<string, unknown>) {
  return {
    getSupported: jest.fn().mockResolvedValue({
      kinds: [{ x402Version: 2, scheme: 'exact', network, extra }],
      extensions: [],
      signers: {},
    }),
    verify: jest.fn().mockResolvedValue({ isValid: true }),
    settle: jest
      .fn()
      .mockResolvedValue({ success: true, transaction: 'tx', network }),
  };
}

function config(env: Record<string, string>): ConcordiumConfigService {
  return new ConcordiumConfigService({
    get: (key: string, fallback?: string) => env[key] ?? fallback,
  } as unknown as ConfigService);
}

const TESTNET = {
  NETWORK: 'testnet',
  CONCORDIUM_PAYMENTS_ENABLED: 'true',
  CONCORDIUM_PAYTO_ADDRESS: PAY_TO,
  CONCORDIUM_FACILITATOR_URL: 'http://facilitator:3009',
};

async function build(env: Record<string, string> = TESTNET) {
  const algorandFacilitator = facilitator(ALGORAND, { feePayer: 'ALGOFEE' });
  const ccdFacilitator = facilitator(CCD, { feePayer: SPONSOR });

  class TestPayments extends ConcordiumPaymentsService {
    protected async createServer(): Promise<x402ResourceServer> {
      const server = new x402ResourceServer(ccdFacilitator);
      server.register(CCD, new ExactConcordiumScheme());
      await server.initialize();
      return server;
    }
  }
  const payments = new TestPayments(config(env));
  const service = new X402Service(
    {
      caip2Network: ALGORAND,
      walletAddress: 'ALGOPAYTO',
      usdcAssetId: '10458941',
    } as unknown as AlgorandConfigService,
    payments,
  );

  const algorandServer = new x402ResourceServer(algorandFacilitator);
  // A generic pass-through scheme stands in for the Algorand one.
  algorandServer.register(ALGORAND, new ExactConcordiumScheme());
  await algorandServer.initialize();
  Object.assign(service, { server: algorandServer });

  return { service, payments, algorandFacilitator, ccdFacilitator };
}

const header = (accepted: PaymentRequirements) =>
  encodePaymentSignatureHeader({
    x402Version: 2,
    accepted,
    payload: { signedTransaction: {} },
  } as PaymentPayload);

const challenge = async (service: X402Service) =>
  service.buildPaymentRequiredResponse(
    'trust',
    'https://testnet.validex.space/v1/validate/trust',
    algorandOffer,
  );

describe('Concordium payments', () => {
  it('offers Algorand first and Concordium second on testnet', async () => {
    const { service } = await build();
    const body = await challenge(service);

    expect(body.accepts).toHaveLength(2);
    expect(body.accepts[0]).toEqual(algorandOffer);
    expect(body.accepts[1]).toEqual({
      scheme: 'exact',
      network: CCD,
      amount: '5000000',
      asset: 'CCD',
      payTo: PAY_TO,
      maxTimeoutSeconds: 300,
      extra: { decimals: 6, feePayer: SPONSOR },
    });
    expect(JSON.stringify(body.extensions)).toContain('concordium');
  });

  it.each([
    ['the flag is off', { ...TESTNET, CONCORDIUM_PAYMENTS_ENABLED: 'false' }],
    ['the network is mainnet', { ...TESTNET, NETWORK: 'mainnet' }],
  ])('offers only Algorand when %s', async (_, env) => {
    const { service, ccdFacilitator } = await build(env);
    const body = await challenge(service);

    expect(body.accepts).toEqual([algorandOffer]);
    expect(JSON.stringify(body.extensions)).not.toContain('concordium');
    expect(ccdFacilitator.getSupported).not.toHaveBeenCalled();
  });

  it('keeps the Algorand offer when the facilitator is unreachable', async () => {
    const { service, ccdFacilitator } = await build();
    ccdFacilitator.getSupported.mockRejectedValue(new Error('ECONNREFUSED'));

    expect((await challenge(service)).accepts).toEqual([algorandOffer]);
  });

  it('routes each payment to its own facilitator', async () => {
    const { service, payments, algorandFacilitator, ccdFacilitator } =
      await build();
    const offer = (await payments.buildRequirements('trust'))!;

    const selected = await service.selectRequirements(
      'trust',
      header(offer),
      algorandOffer,
    );
    expect(selected).toEqual(offer);
    await service.verifyPayment(header(offer), selected!);
    await service.settlePayment(header(offer), selected!);
    expect(ccdFacilitator.verify).toHaveBeenCalledTimes(1);
    expect(ccdFacilitator.settle).toHaveBeenCalledTimes(1);
    expect(algorandFacilitator.verify).not.toHaveBeenCalled();

    const algorand = await service.selectRequirements(
      'trust',
      header(algorandOffer),
      algorandOffer,
    );
    expect(algorand).toBe(algorandOffer);
    await service.verifyPayment(header(algorandOffer), algorand!);
    expect(algorandFacilitator.verify).toHaveBeenCalledTimes(1);
    expect(ccdFacilitator.verify).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['amount', { amount: '1' }],
    ['payTo', { payTo: SPONSOR }],
    ['asset', { asset: 'USDR' }],
    ['timeout', { maxTimeoutSeconds: 3600 }],
    ['fee payer', { extra: { decimals: 6, feePayer: PAY_TO } }],
  ])('rejects a payment that changes the %s', async (_, change) => {
    const { service, payments } = await build();
    const offer = (await payments.buildRequirements('trust'))!;

    await expect(
      service.selectRequirements(
        'trust',
        header({ ...offer, ...change }),
        algorandOffer,
      ),
    ).resolves.toBeNull();
  });

  it('rejects the price of a cheaper route', async () => {
    const { service, payments } = await build();
    const cheap = (await payments.buildRequirements('trust'))!;

    await expect(
      service.selectRequirements('full', header(cheap), algorandOffer),
    ).resolves.toBeNull();
  });

  it('checks an unreadable header against Algorand, as before', async () => {
    const { service } = await build();

    await expect(
      service.selectRequirements('trust', 'not-base64-json', algorandOffer),
    ).resolves.toBe(algorandOffer);
  });
});
