import { Module } from '@nestjs/common';
import { ConcordiumRegistryProvider } from './concordium-registry.provider';
import { ConcordiumSdkLoader } from './concordium-sdk.loader';

@Module({
  providers: [ConcordiumRegistryProvider, ConcordiumSdkLoader],
  exports: [ConcordiumRegistryProvider, ConcordiumSdkLoader],
})
export class ConcordiumModule {}
