import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { X402Service } from './x402.service';
import {
  PAYMENT_HEADER,
  PROTECTED_ROUTES,
  type TierKey,
} from './x402.constants';

/**
 * Enforces x402 payment requirements on protected routes: checks for PAYMENT-SIGNATURE,
 * verifies payment with the facilitator, and settles before handler execution.
 * If no payment header is present, returns 402 with PAYMENT-REQUIRED header and challenge body.
 */
async function enforceX402Payment(
  x402Service: X402Service,
  tier: TierKey,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const requirements = await x402Service.buildPaymentRequirements(tier);

  const rawHeader = request.headers[PAYMENT_HEADER];
  const paymentHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  if (!paymentHeader) {
    const resourceUrl = `${request.protocol}://${request.hostname}${request.url}`;
    const body = await x402Service.buildPaymentRequiredResponse(
      tier,
      resourceUrl,
      requirements,
    );
    // The JSON body is what the Bazaar crawler and humans read, but x402 v2
    // clients (e.g. @x402/axios) resolve payment requirements from the
    // PAYMENT-REQUIRED header specifically - without it they can't actually
    // pay, even though the 402 status and body look correct.
    await reply
      .code(402)
      .header('Content-Type', 'application/json')
      .header('PAYMENT-REQUIRED', x402Service.buildPaymentRequiredHeader(body))
      .send(body);
    return;
  }

  const selected = await x402Service.selectRequirements(
    tier,
    paymentHeader,
    requirements,
  );
  if (!selected) {
    await reply
      .code(402)
      .header('Content-Type', 'application/json')
      .send({ error: 'Payment does not match the requirements' });
    return;
  }

  const verifyResult = await x402Service.verifyPayment(paymentHeader, selected);
  if (!verifyResult.valid) {
    await reply
      .code(402)
      .header('Content-Type', 'application/json')
      .send({ error: verifyResult.reason ?? 'Invalid payment' });
    return;
  }

  const settleResult = await x402Service.settlePayment(paymentHeader, selected);
  if (!settleResult.success) {
    await reply
      .code(402)
      .header('Content-Type', 'application/json')
      .send({ error: 'Settlement failed' });
    return;
  }

  // These are response headers, not request headers - the request object
  // has already been read by this point, so mutating its headers would
  // never reach the client. x402 client libraries (e.g. @x402/axios) read
  // PAYMENT-RESPONSE/X-PAYMENT-RESPONSE off the response to confirm
  // settlement.
  if (settleResult.encodedResponseHeader) {
    reply.header('PAYMENT-RESPONSE', settleResult.encodedResponseHeader);
    reply.header('X-PAYMENT-RESPONSE', settleResult.encodedResponseHeader);
  }
  if (settleResult.txId) {
    reply.header('X-PAYMENT-TX-ID', settleResult.txId);
  }
}

/**
 * Attaches the paywall to every route listed in PROTECTED_ROUTES. Must run
 * after app.init() so Nest has registered its routes and X402Service is ready.
 */
export function registerX402Hook(
  fastify: FastifyInstance,
  x402Service: X402Service,
): void {
  // Keyed by PROTECTED_ROUTES (the real paid POST routes).
  fastify.addHook(
    'preHandler',
    async (request: FastifyRequest, reply: FastifyReply) => {
      // Match on the route Fastify resolved, never on the raw URL: the router
      // normalises percent-encoding and ";" suffixes before choosing a
      // handler, so the raw URL can differ from the route that will run.
      // Unmatched requests have no route URL and fall through to the 404.
      const routeKey = `${request.method} ${request.routeOptions.url}`;
      const tier = PROTECTED_ROUTES[routeKey];
      if (!tier) return;
      await enforceX402Payment(x402Service, tier, request, reply);
    },
  );
}
