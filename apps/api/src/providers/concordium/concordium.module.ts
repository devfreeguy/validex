import { Module } from '@nestjs/common';
import { ConcordiumRegistryProvider } from './concordium-registry.provider';

@Module({
  providers: [ConcordiumRegistryProvider],
  exports: [ConcordiumRegistryProvider],
})
export class ConcordiumModule {}
