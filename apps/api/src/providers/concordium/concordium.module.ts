import { Module } from '@nestjs/common';
import { ConcordiumRegistryProvider } from './concordium-registry.provider';
import { ConcordiumSdkLoader } from './concordium-sdk.loader';
import { ConcordiumChainService } from './concordium-chain.service';
import { ConcordiumMcpClient } from './concordium-mcp.client';

@Module({
  providers: [
    ConcordiumRegistryProvider,
    ConcordiumSdkLoader,
    ConcordiumMcpClient,
    ConcordiumChainService,
  ],
  exports: [
    ConcordiumRegistryProvider,
    ConcordiumSdkLoader,
    ConcordiumMcpClient,
    ConcordiumChainService,
  ],
})
export class ConcordiumModule {}
