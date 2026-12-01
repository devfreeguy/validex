-- CreateEnum
CREATE TYPE "ReportAnchorStatus" AS ENUM ('pending', 'submitted', 'finalized', 'failed');

-- CreateTable
CREATE TABLE "report_anchors" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "reportHash" TEXT NOT NULL,
    "txHash" TEXT,
    "status" "ReportAnchorStatus" NOT NULL DEFAULT 'pending',
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_anchors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "report_anchors_analysisId_key" ON "report_anchors"("analysisId");

-- AddForeignKey
ALTER TABLE "report_anchors" ADD CONSTRAINT "report_anchors_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "analyses"("analysisId") ON DELETE RESTRICT ON UPDATE CASCADE;
