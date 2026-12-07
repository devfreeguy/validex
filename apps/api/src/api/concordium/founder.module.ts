import { Module } from '@nestjs/common';
import { ConcordiumModule } from '@/providers/concordium/concordium.module';
import { FounderController } from './founder.controller';
import { FounderService } from './founder.service';
import { IpRateLimitGuard } from './ip-rate-limit.guard';

@Module({
  imports: [ConcordiumModule],
  controllers: [FounderController],
  providers: [FounderService, IpRateLimitGuard],
})
export class FounderModule {}
