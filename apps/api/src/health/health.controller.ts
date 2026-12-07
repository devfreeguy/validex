import { Controller, Get } from '@nestjs/common';
import { AlgorandConfigService } from '@/config/algorand.config';
import { ConcordiumConfigService } from '@/config/concordium.config';

@Controller('health')
export class HealthController {
  constructor(
    private readonly algorandConfig: AlgorandConfigService,
    private readonly concordiumConfig: ConcordiumConfigService,
  ) {}

  @Get()
  check() {
    return {
      status: 'ok',
      network: this.algorandConfig.network,
      facilitator: this.algorandConfig.facilitatorUrl,
      timestamp: new Date().toISOString(),
      ...(this.concordiumConfig.paymentsEnabled
        ? {
            concordiumPayments: {
              network: this.concordiumConfig.paymentNetwork,
              asset: this.concordiumConfig.paymentAsset,
            },
          }
        : {}),
    };
  }
}
