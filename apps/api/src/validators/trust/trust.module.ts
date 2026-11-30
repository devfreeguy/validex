import { Module } from '@nestjs/common';
import { DnsModule } from '@/providers/dns/dns.module';
import { RdapModule } from '@/providers/rdap/rdap.module';
import { CrawlerModule } from '@/providers/crawler/crawler.module';
import { ConcordiumModule } from '@/providers/concordium/concordium.module';
import { HTTPSValidator } from './https.validator';
import { MXValidator } from './mx.validator';
import { DomainAgeValidator } from './domain-age.validator';
import { ConcordiumAgentValidator } from './concordium-agent.validator';

const VALIDATORS = [
  HTTPSValidator,
  MXValidator,
  DomainAgeValidator,
  ConcordiumAgentValidator,
];

@Module({
  imports: [DnsModule, RdapModule, CrawlerModule, ConcordiumModule],
  providers: [...VALIDATORS],
  exports: [...VALIDATORS],
})
export class TrustValidatorsModule {}
