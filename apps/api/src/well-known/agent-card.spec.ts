import { createHash } from 'node:crypto';
import { RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AlgorandConfigService } from '@/config/algorand.config';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { RootDiscoveryController } from './root-discovery.controller';
import { WellKnownController } from './well-known.controller';

/** Config with no environment overrides, so the built-in values are used. */
const concordium = (env: Record<string, string> = {}) =>
  new ConcordiumConfigService({
    get: (key: string) => env[key],
  } as never);

async function boot(
  network: 'testnet' | 'mainnet',
  config = concordium(),
): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [WellKnownController, RootDiscoveryController],
    providers: [
      {
        provide: AlgorandConfigService,
        useValue: { network, usdcAssetId: '1', walletAddress: 'A' },
      },
      { provide: ConcordiumConfigService, useValue: config },
    ],
  }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );
  app.setGlobalPrefix('v1', {
    exclude: [
      '',
      '.well-known/agent-card.json',
      '.well-known/agent.json',
      'llms.txt',
    ].map((path) => ({ path, method: RequestMethod.GET })),
  });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

describe('agent card and Concordium discovery', () => {
  it('serves bytes whose SHA-256 is the registered card hash', async () => {
    const app = await boot('testnet');

    const response = await app.inject('/.well-known/agent-card.json');

    expect(response.headers['content-type']).toContain('application/json');
    expect(createHash('sha256').update(response.rawPayload).digest('hex')).toBe(
      concordium().agentCardSha256,
    );
    await app.close();
  });

  it('keeps the generated card on mainnet', async () => {
    const app = await boot('mainnet');

    const card = (await app.inject('/.well-known/agent-card.json')).json();

    expect(card.authentication.protocol).toBe('x402');
    await app.close();
  });

  it.each(['testnet', 'mainnet'] as const)(
    'shows the badge only on testnet (%s)',
    async (network) => {
      const config = concordium({ VALIDEX_AGENT_BADGE: 'BadgeABC' });
      const url =
        'https://agent-registry-mcp.concordium.com/v1/check-badge/BadgeABC?network=testnet';
      const app = await boot(network, config);

      const [agent, llms, home] = await Promise.all([
        app.inject('/.well-known/agent.json'),
        app.inject('/llms.txt'),
        app.inject('/'),
      ]);

      const shown = network === 'testnet';
      expect(agent.json().verifiedByConcordium?.badgeCheckUrl).toBe(
        shown ? url : undefined,
      );
      expect(llms.body.includes(url)).toBe(shown);
      expect(home.body.includes('Verified by Concordium</a>')).toBe(shown);
      await app.close();
    },
  );
});
