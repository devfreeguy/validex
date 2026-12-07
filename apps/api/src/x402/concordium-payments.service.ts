import { Injectable, Logger } from '@nestjs/common';
import { ExactConcordiumScheme } from '@x402/concordium/exact/server';
import { HTTPFacilitatorClient, x402ResourceServer } from '@x402/core/server';
import type { Network, PaymentRequirements } from '@x402/core/types';
import { ConcordiumConfigService } from '@/config/concordium.config';
import { usdAtomicToMicroCcd } from './ccd-price.util';
import {
  PAYMENT_TIMEOUT_SECONDS,
  TIER_PRICE_ATOMIC,
  TierKey,
} from './x402.constants';

/** Longer than the facilitator's wait for finalization. */
const FACILITATOR_TIMEOUT_MS = 90_000;

/**
 * Concordium testnet as a second way to pay. It has its own x402 resource
 * server, so a missing or failing Concordium facilitator never affects the
 * Algorand one.
 */
@Injectable()
export class ConcordiumPaymentsService {
  private readonly logger = new Logger(ConcordiumPaymentsService.name);
  private server?: Promise<x402ResourceServer>;

  constructor(private readonly config: ConcordiumConfigService) {}

  get enabled(): boolean {
    return this.config.paymentsEnabled;
  }

  handles(network: unknown): boolean {
    return this.enabled && network === this.config.paymentNetwork;
  }

  /** The initialised resource server. A failed start is retried next time. */
  getServer(): Promise<x402ResourceServer> {
    this.server ??= this.createServer().catch((err: unknown) => {
      this.server = undefined;
      throw err;
    });
    return this.server;
  }

  /** Null when disabled or the facilitator cannot be reached. */
  async buildRequirements(tier: TierKey): Promise<PaymentRequirements | null> {
    if (!this.enabled) return null;
    try {
      const server = await this.getServer();
      const [requirements] = await server.buildPaymentRequirements({
        scheme: 'exact',
        payTo: this.config.payToAddress,
        network: this.config.paymentNetwork as Network,
        maxTimeoutSeconds: PAYMENT_TIMEOUT_SECONDS,
        price: {
          asset: this.config.paymentAsset,
          amount: usdAtomicToMicroCcd(
            TIER_PRICE_ATOMIC[tier],
            this.config.ccdPerUsd,
          ),
        },
        extra: { decimals: 6 },
      });
      return requirements;
    } catch (err) {
      this.logger.warn(`Concordium payments unavailable: ${String(err)}`);
      return null;
    }
  }

  protected async createServer(): Promise<x402ResourceServer> {
    const server = new x402ResourceServer(
      new HTTPFacilitatorClient({
        url: this.config.facilitatorUrl,
        timeoutMs: FACILITATOR_TIMEOUT_MS,
      }),
    );
    server.register(
      this.config.paymentNetwork as Network,
      new ExactConcordiumScheme(),
    );
    await server.initialize();
    return server;
  }
}
