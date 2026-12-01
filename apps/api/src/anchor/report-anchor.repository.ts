import { Injectable } from '@nestjs/common';
import { DatabaseService } from '@/database/database.service';
import type { ReportAnchor } from '@/generated/prisma/client';

@Injectable()
export class ReportAnchorRepository {
  constructor(private readonly db: DatabaseService) {}

  async createPending(data: {
    analysisId: string;
    network: string;
    reportHash: string;
  }): Promise<ReportAnchor> {
    return this.db.client.reportAnchor.create({
      data: { ...data, status: 'pending' },
    });
  }

  async findByAnalysisId(analysisId: string): Promise<ReportAnchor | null> {
    return this.db.client.reportAnchor.findUnique({ where: { analysisId } });
  }

  async markSubmitted(analysisId: string, txHash: string): Promise<void> {
    await this.db.client.reportAnchor.update({
      where: { analysisId },
      data: { status: 'submitted', txHash },
    });
  }

  async markFinalized(analysisId: string): Promise<void> {
    await this.db.client.reportAnchor.update({
      where: { analysisId },
      data: { status: 'finalized', errorMessage: null },
    });
  }

  /** Keeps any txHash, so a failed anchor can still be looked up on chain. */
  async markFailed(analysisId: string, errorMessage: string): Promise<void> {
    await this.db.client.reportAnchor.update({
      where: { analysisId },
      data: { status: 'failed', errorMessage: errorMessage.slice(0, 500) },
    });
  }
}
