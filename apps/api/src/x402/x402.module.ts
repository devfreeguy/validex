import { Global, Module } from '@nestjs/common';
import { X402Service } from './x402.service';
import { ConcordiumPaymentsService } from './concordium-payments.service';

@Global()
@Module({
  providers: [X402Service, ConcordiumPaymentsService],
  exports: [X402Service],
})
export class X402Module {}
