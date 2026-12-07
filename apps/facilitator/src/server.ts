import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { x402Facilitator } from '@x402/core/facilitator';
import type { PaymentPayload, PaymentRequirements } from '@x402/core/types';
import { ASSET, MAX_EXPIRY_SECONDS, NETWORK } from './config.js';

const MAX_BODY_BYTES = 32 * 1024;

export type Facilitator = Pick<
  x402Facilitator,
  'getSupported' | 'verify' | 'settle'
>;

export interface ServerOptions {
  facilitator: Facilitator;
  payTo: string;
  log?: (line: string) => void;
}

/**
 * What this sponsor will pay fees for, whatever the caller says: testnet CCD
 * sent to the Validex payTo account. The scheme then checks the signed
 * transaction against these requirements, including the exact amount.
 */
export function guardRequirements(
  requirements: PaymentRequirements,
  payTo: string,
): string | null {
  if (requirements.scheme !== 'exact') return 'unsupported_scheme';
  if (requirements.network !== NETWORK) return 'unsupported_network';
  if (requirements.asset !== ASSET) return 'unsupported_asset';
  if (requirements.payTo !== payTo) return 'unexpected_pay_to';
  if (!/^[1-9]\d*$/.test(String(requirements.amount))) return 'invalid_amount';
  if (!(requirements.maxTimeoutSeconds <= MAX_EXPIRY_SECONDS)) {
    return 'timeout_too_long';
  }
  return null;
}

/** One payment per sender and nonce at a time, so a copy cannot ride along. */
function replayKey(payload: PaymentPayload): string {
  const header = (
    payload.payload as {
      signedTransaction?: { header?: { sender?: unknown; nonce?: unknown } };
    }
  )?.signedTransaction?.header;
  return `${String(header?.sender)}:${String(header?.nonce)}`;
}

async function readBody(request: IncomingMessage): Promise<{
  paymentPayload: PaymentPayload;
  paymentRequirements: PaymentRequirements;
}> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new Error('body_too_large');
    chunks.push(chunk as Buffer);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!body?.paymentPayload?.accepted || !body?.paymentRequirements) {
    throw new Error('missing_fields');
  }
  return body;
}

export function createFacilitatorServer(options: ServerOptions): Server {
  const { facilitator, payTo, log = console.log } = options;
  const inFlight = new Set<string>();

  async function settle(
    payload: PaymentPayload,
    requirements: PaymentRequirements,
  ) {
    const refuse = (errorReason: string) => ({
      success: false,
      errorReason,
      transaction: '',
      network: NETWORK,
    });
    const rejected = guardRequirements(requirements, payTo);
    if (rejected) return refuse(rejected);

    const key = replayKey(payload);
    if (inFlight.has(key)) return refuse('payment_already_in_progress');
    inFlight.add(key);
    try {
      return await facilitator.settle(payload, requirements);
    } finally {
      inFlight.delete(key);
    }
  }

  async function route(request: IncomingMessage): Promise<[number, unknown]> {
    const path = `${request.method} ${request.url}`;
    if (path === 'GET /health')
      return [200, { status: 'ok', network: NETWORK }];
    if (path === 'GET /supported') return [200, facilitator.getSupported()];
    if (path !== 'POST /verify' && path !== 'POST /settle') {
      return [404, { error: 'not_found' }];
    }

    let body;
    try {
      body = await readBody(request);
    } catch {
      return [400, { error: 'bad_request' }];
    }
    const { paymentPayload, paymentRequirements } = body;

    if (path === 'POST /verify') {
      const rejected = guardRequirements(paymentRequirements, payTo);
      if (rejected) return [200, { isValid: false, invalidReason: rejected }];
      const result = await facilitator.verify(
        paymentPayload,
        paymentRequirements,
      );
      if (!result.isValid) log(`verify rejected: ${result.invalidReason}`);
      return [200, result];
    }

    const result = await settle(paymentPayload, paymentRequirements);
    log(
      result.success
        ? `settled ${result.transaction} amount=${paymentRequirements.amount}`
        : `settle failed: ${result.errorReason} tx=${result.transaction || 'none'}`,
    );
    return [200, result];
  }

  return createServer((request, response) => {
    route(request)
      .catch((error: unknown): [number, unknown] => {
        log(`error: ${error instanceof Error ? error.message : String(error)}`);
        return [500, { error: 'internal_error' }];
      })
      .then(([status, body]) => {
        response.writeHead(status, { 'content-type': 'application/json' });
        response.end(JSON.stringify(body));
      });
  });
}
