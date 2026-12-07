import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AgentCardDto,
  BadgeDto,
  CardCheckDto,
  RegisterPayloadDto,
  SetUriPayloadDto,
} from './dto/founder.dto';
import { FounderService } from './founder.service';
import { HourlyLimit, IpRateLimitGuard } from './ip-rate-limit.guard';

/** Free and rate limited. Deliberately absent from PROTECTED_ROUTES. */
@Controller('concordium')
@UseGuards(IpRateLimitGuard)
export class FounderController {
  constructor(private readonly founder: FounderService) {}

  @Post('agent-card')
  @HttpCode(200)
  async agentCard(@Body() dto: AgentCardDto) {
    return { success: true, data: await this.founder.buildAgentCard(dto) };
  }

  @Post('agent-card/check')
  @HttpCode(200)
  async check(@Body() dto: CardCheckDto) {
    return { success: true, data: await this.founder.checkCard(dto) };
  }

  @Post('register-payload')
  @HttpCode(200)
  async registerPayload(@Body() dto: RegisterPayloadDto) {
    return { success: true, data: await this.founder.buildRegister(dto) };
  }

  @Post('badge')
  @HttpCode(200)
  async badge(@Body() dto: BadgeDto) {
    return { success: true, data: await this.founder.getBadge(dto) };
  }

  @Post('set-uri-payload')
  @HttpCode(200)
  async setUriPayload(@Body() dto: SetUriPayloadDto) {
    return { success: true, data: await this.founder.buildSetUri(dto) };
  }

  /** Polled while a signed transaction finalizes. */
  @Get('transaction/:hash')
  @HourlyLimit(240)
  async transaction(@Param('hash') hash: string) {
    return { success: true, data: await this.founder.getTransaction(hash) };
  }
}
