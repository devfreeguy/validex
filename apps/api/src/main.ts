import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { Logger, LoggerErrorInterceptor } from 'nestjs-pino';
import { AppModule } from './app.module';
import { X402Service } from '@/x402/x402.service';
import { registerX402Hook } from '@/x402/x402.hook';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: true }),
    { bufferLogs: true },
  );

  app.useLogger(app.get(Logger));
  app.useGlobalInterceptors(new LoggerErrorInterceptor());

  // Every x402/agent discovery file must live at the literal domain root
  // (not under /v1) for the various crawlers/spec readers to find it -
  // excluded from the /v1 prefix rather than moved out of Nest entirely, so
  // they still go through the normal Nest pipeline (unlike the raw-Fastify
  // payment hook below, which has to sit outside Nest's routing for
  // unrelated reasons). See WellKnownController/RootDiscoveryController.
  const DISCOVERY_ROOT_PATHS = [
    '',
    '.well-known/x402',
    '.well-known/agent-card.json',
    '.well-known/agent.json',
    '.well-known/ai-plugin.json',
    '.well-known/mcp.json',
    'llms.txt',
    'agents.md',
    'robots.txt',
    'favicon-32.png',
    'apple-touch-icon.png',
    'og.png',
    'openapi.json',
  ];
  app.setGlobalPrefix('v1', {
    exclude: DISCOVERY_ROOT_PATHS.map((path) => ({
      path,
      method: RequestMethod.GET,
    })),
  });

  // This is a public, payment-gated API meant to be called from arbitrary
  // browser-based clients (including our own /app) and AI agents - there's
  // no cookie/session auth to protect, so allow any origin. allowedHeaders
  // is left unset so @fastify/cors reflects back whatever the browser's
  // preflight actually requested (covers the custom PAYMENT-SIGNATURE
  // header and whatever else an x402 client library sends) instead of an
  // incomplete hardcoded list.
  app.enableCors({
    origin: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    exposedHeaders: [
      'PAYMENT-REQUIRED',
      'PAYMENT-RESPONSE',
      'X-PAYMENT-RESPONSE',
      'X-PAYMENT-TX-ID',
    ],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableShutdownHooks();

  // X402Service.onModuleInit (registers the AVM scheme and fetches the
  // facilitator's supported kinds) must have run before the hook below can
  // build payment requirements, so the app must be fully initialized first.
  await app.init();

  const x402Service = app.get(X402Service);
  const fastify = app.getHttpAdapter().getInstance();

  registerX402Hook(fastify, x402Service);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT') ?? 3000;

  await app.listen(port, '0.0.0.0');
}

void bootstrap();
