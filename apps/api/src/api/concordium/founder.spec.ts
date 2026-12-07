import { createHash } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import axios from 'axios';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { ConcordiumChainService } from '@/providers/concordium/concordium-chain.service';
import {
  ConcordiumMcpClient,
  McpError,
} from '@/providers/concordium/concordium-mcp.client';
import { PROTECTED_ROUTES } from '@/x402/x402.constants';
import { FounderController } from './founder.controller';
import { FounderService } from './founder.service';
import { IpRateLimitGuard } from './ip-rate-limit.guard';

jest.mock('@x402/avm', () => ({}));

const ACCOUNT = '3dqQB5JFfezgm7iCzMAUYCspwutdQoiJBMbGN5HzoHwoBjyScm';
const URI = 'https://founder.example/agent-card.json';
const sha256 = (value: string | Buffer) =>
  createHash('sha256').update(value).digest('hex');
const CARD = '{\n  "name": "Agent"\n}';
const HASH = sha256(CARD);

const outputs: Record<string, Record<string, unknown>> = {
  build_agent_card: { agent_card_json: CARD, metadata_hash_hex: HASH },
  build_register: { receive_name: 'CIS-8004.register', parameter_hex: '00' },
  build_set_agent_uri: { receive_name: 'CIS-8004.setAgentURI' },
  contract_info: {
    cis8004_contract: { index: 12802, subindex: 0 },
    cis8004_module_ref: 'ab'.repeat(32),
  },
  token_address: { token_address: 'JyP9Badge' },
  get_badge_json: { extension: { uri: 'badge' }, registrations_entry: {} },
};

describe('Founder endpoints', () => {
  const mcp = { call: jest.fn() };
  const chain = {
    getModuleSchema: jest
      .fn()
      .mockResolvedValue({ type: 'versioned', base64: 'AA==' }),
    getUpdateStatus: jest.fn().mockResolvedValue('finalized'),
  };
  let app: NestFastifyApplication;
  let service: FounderService;

  beforeEach(async () => {
    mcp.call.mockReset();
    mcp.call.mockImplementation(async (name: string) => outputs[name]);
    const module = await Test.createTestingModule({
      controllers: [FounderController],
      providers: [
        FounderService,
        IpRateLimitGuard,
        Reflector,
        { provide: ConcordiumMcpClient, useValue: mcp },
        { provide: ConcordiumChainService, useValue: chain },
        {
          provide: ConcordiumConfigService,
          useValue: { registryUrl: 'https://r', indexerUrl: 'https://i' },
        },
      ],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    service = module.get(FounderService);
    service.indexerDelayMs = 0;
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  const post = (path: string, payload: object) =>
    app.inject({ method: 'POST', url: `/concordium/${path}`, payload });

  const register = {
    account: ACCOUNT,
    agentUri: URI,
    metadataHashHex: HASH,
  };

  it('returns the builder output for a card', async () => {
    const res = await post('agent-card', {
      account: ACCOUNT,
      name: 'Agent',
      description: 'Does things',
      agentUri: URI,
      skills: [{ name: 'Answer Questions!', description: 'Answers' }],
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual(outputs.build_agent_card);
    expect(mcp.call).toHaveBeenCalledWith(
      'build_agent_card',
      expect.objectContaining({
        owner_account: ACCOUNT,
        skills: [expect.objectContaining({ id: 'answer-questions' })],
      }),
    );
  });

  it('refuses a card whose hash does not match', async () => {
    mcp.call.mockResolvedValue({
      agent_card_json: CARD,
      metadata_hash_hex: '0'.repeat(64),
    });
    const res = await post('agent-card', {
      account: ACCOUNT,
      name: 'Agent',
      description: 'd',
      agentUri: URI,
      skills: [],
    });
    expect(res.statusCode).toBe(502);
  });

  it('adds the schema to both sign-ready payloads', async () => {
    const first = await post('register-payload', register);
    expect(first.json().data).toMatchObject({
      receive_name: 'CIS-8004.register',
      schema: { type: 'versioned' },
    });
    const second = await post('set-uri-payload', { ...register, tokenId: 7 });
    expect(second.json().data.receive_name).toBe('CIS-8004.setAgentURI');
    expect(mcp.call).toHaveBeenCalledWith(
      'build_set_agent_uri',
      expect.objectContaining({ token_id: 7 }),
    );
  });

  it('finds the new token and returns its badge', async () => {
    const get = jest
      .spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: { network: 'testnet', agents: [] } })
      .mockResolvedValue({
        data: {
          network: 'testnet',
          agents: [
            {
              token_id: 9,
              agent_uri: URI,
              metadata_hash_hex: HASH,
              status: 'Active',
            },
          ],
        },
      });
    const res = await post('badge', register);
    expect(res.json().data).toMatchObject({
      tokenId: 9,
      badge: 'JyP9Badge',
      extension: { uri: 'badge' },
    });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('reports an agent that is not indexed', async () => {
    jest
      .spyOn(axios, 'get')
      .mockResolvedValue({ data: { network: 'testnet', agents: [] } });
    expect((await post('badge', register)).statusCode).toBe(404);
  });

  it('matches identical bytes and rejects reformatted JSON', async () => {
    const serve = (body: string) =>
      (service.fetchCard = async () => ({
        status: 200,
        body: Buffer.from(body),
        finalUrl: URI,
      }));
    serve(CARD);
    const same = await post('agent-card/check', {
      url: URI,
      expectedHashHex: HASH,
    });
    expect(same.json().data.match).toBe(true);

    serve(JSON.stringify(JSON.parse(CARD)));
    const changed = await post('agent-card/check', {
      url: URI,
      expectedHashHex: HASH,
    });
    expect(changed.json().data.match).toBe(false);
    expect(changed.json().data.message).toContain('reformatted');
  });

  it('explains a URL it will not fetch', async () => {
    const res = await post('agent-card/check', {
      url: 'https://127.0.0.1/card.json',
      expectedHashHex: HASH,
    });
    expect(res.json().data).toMatchObject({ match: false });
  });

  it('passes a builder refusal on', async () => {
    mcp.call.mockRejectedValue(new McpError('build_register failed: bad'));
    const res = await post('register-payload', register);
    expect(res.statusCode).toBe(502);
    expect(res.json().message).toContain('bad');
  });

  it('rejects unknown fields such as a key', async () => {
    const res = await post('register-payload', {
      ...register,
      privateKey: 'x',
    });
    expect(res.statusCode).toBe(400);
    expect(mcp.call).not.toHaveBeenCalled();
  });

  it('allows 10 requests an hour per IP on each route', async () => {
    for (let i = 0; i < 10; i++) {
      expect((await post('register-payload', register)).statusCode).toBe(200);
    }
    expect((await post('register-payload', register)).statusCode).toBe(429);
    expect(
      (await post('set-uri-payload', { ...register, tokenId: 1 })).statusCode,
    ).toBe(200);
  });

  it('keeps these routes free', () => {
    expect(
      Object.keys(PROTECTED_ROUTES).filter((r) => r.includes('concordium')),
    ).toEqual([]);
  });
});
