import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/database/database.module';
import { ConcordiumModule } from '@/providers/concordium/concordium.module';
import { AnchorService } from './anchor.service';
import { AnchorProcessor } from './anchor.processor';
import { ReportAnchorRepository } from './report-anchor.repository';

@Module({
  imports: [DatabaseModule, ConcordiumModule],
  providers: [AnchorService, AnchorProcessor, ReportAnchorRepository],
  exports: [AnchorService],
})
export class AnchorModule {}
