import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const ACCOUNT = /^[1-9A-HJ-NP-Za-km-z]{48,52}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const HTTPS_URL = {
  protocols: ['https'],
  require_protocol: true,
};

export class SkillDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;
}

export class AgentCardDto {
  @Matches(ACCOUNT)
  account!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  description!: string;

  @IsUrl(HTTPS_URL)
  @MaxLength(300)
  agentUri!: string;

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SkillDto)
  skills!: SkillDto[];

  /** Service name to URL. */
  @IsOptional()
  @IsObject()
  services?: Record<string, unknown>;
}

export class CardCheckDto {
  @IsString()
  @MaxLength(300)
  url!: string;

  @Matches(SHA256)
  expectedHashHex!: string;
}

export class RegisterPayloadDto {
  @Matches(ACCOUNT)
  account!: string;

  @IsUrl(HTTPS_URL)
  @MaxLength(300)
  agentUri!: string;

  @Matches(SHA256)
  metadataHashHex!: string;
}

/** The registered agent is found by its owner, URI and card hash. */
export class BadgeDto extends RegisterPayloadDto {}

export class SetUriPayloadDto extends RegisterPayloadDto {
  @IsInt()
  @Min(0)
  tokenId!: number;
}
