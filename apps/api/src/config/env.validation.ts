import * as Joi from 'joi';
import {
  DEFAULT_CONCORDIUM_CCD_PER_USD,
  DEFAULT_CONCORDIUM_GRPC_ENDPOINT,
  DEFAULT_CONCORDIUM_INDEXER_URL,
  DEFAULT_CONCORDIUM_REGISTRY_URL,
  DEFAULT_VALIDEX_AGENT_BADGE,
  DEFAULT_VALIDEX_AGENT_CARD_SHA256,
} from './concordium.config';

export const envValidationSchema = Joi.object({
  // App
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  ALGORITHM_VERSION: Joi.string().required(),

  // Network
  NETWORK: Joi.string().valid('testnet', 'mainnet').required(),

  // Algorand Mainnet (required only when NETWORK=mainnet)
  ALGO_MAINNET_WALLET_ADDRESS: Joi.string().when('NETWORK', {
    is: 'mainnet',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  // Kept as a string (not Joi.number()) even though it's numeric on-chain -
  // @x402/core's PaymentRequirements.asset is typed `string`, and the
  // AlgorandConfigService.usdcAssetId contract downstream is also `string`.
  // Joi.number() would coerce this at validation time despite the string
  // type annotation, silently turning "asset" into a JSON number on the
  // wire - the facilitator's string comparison against the decoded
  // transaction's asset ID then fails despite both sides being the same
  // value ("expected 10458941, got 10458941").
  ALGO_MAINNET_USDC_ASSET_ID: Joi.string().default('31566704'),
  ALGO_MAINNET_FACILITATOR_URL: Joi.string().when('NETWORK', {
    is: 'mainnet',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),

  // Algorand Testnet (required only when NETWORK=testnet)
  ALGO_TESTNET_WALLET_ADDRESS: Joi.string().when('NETWORK', {
    is: 'testnet',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  ALGO_TESTNET_USDC_ASSET_ID: Joi.string().default('10458941'),
  ALGO_TESTNET_FACILITATOR_URL: Joi.string().when('NETWORK', {
    is: 'testnet',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),

  // GitHub
  GITHUB_TOKEN: Joi.string().required(),

  // Groq
  GROQ_API_KEY: Joi.string().required(),
  GROQ_MODEL: Joi.string().default('openai/gpt-oss-120b'),

  // Database (Neon)
  // DATABASE_URL: pooled/PgBouncer connection, used by Prisma Client at runtime.
  // DATABASE_DIRECT_URL: direct connection, used by Prisma Migrate to bypass PgBouncer.
  DATABASE_URL: Joi.string().required(),
  DATABASE_DIRECT_URL: Joi.string().required(),

  // Redis
  REDIS_URL: Joi.string().required(),
  REDIS_KEY_PREFIX: Joi.string().default('validex'),

  // Concordium report anchoring (testnet only)
  CONCORDIUM_ANCHOR_ENABLED: Joi.boolean().default(false),
  CONCORDIUM_ANCHOR_KEY_PATH: Joi.string().when('CONCORDIUM_ANCHOR_ENABLED', {
    is: true,
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),
  // host:port of a testnet node, TLS.
  CONCORDIUM_GRPC_ENDPOINT: Joi.string()
    .pattern(/^[^\s/:]+:\d{1,5}$/)
    .empty('')
    .default(DEFAULT_CONCORDIUM_GRPC_ENDPOINT),

  // Concordium x402 payments (testnet only; ignored on mainnet)
  CONCORDIUM_PAYMENTS_ENABLED: Joi.boolean().default(false),
  CONCORDIUM_PAYTO_ADDRESS: Joi.string().when('CONCORDIUM_PAYMENTS_ENABLED', {
    is: true,
    then: Joi.string()
      .pattern(/^[1-9A-HJ-NP-Za-km-z]{45,55}$/)
      .required(),
    otherwise: Joi.optional().allow(''),
  }),
  CONCORDIUM_FACILITATOR_URL: Joi.string().when('CONCORDIUM_PAYMENTS_ENABLED', {
    is: true,
    then: Joi.string()
      .uri({ scheme: ['http', 'https'] })
      .required(),
    otherwise: Joi.optional().allow(''),
  }),
  CONCORDIUM_CCD_PER_USD: Joi.string()
    .pattern(/^(?=.*[1-9])\d+(\.\d{1,6})?$/)
    .empty('')
    .default(DEFAULT_CONCORDIUM_CCD_PER_USD),

  // Concordium Agent Registry (testnet only)
  CONCORDIUM_REGISTRY_URL: Joi.string()
    .uri()
    .empty('')
    .default(DEFAULT_CONCORDIUM_REGISTRY_URL),
  CONCORDIUM_INDEXER_URL: Joi.string()
    .uri()
    .empty('')
    .default(DEFAULT_CONCORDIUM_INDEXER_URL),
  VALIDEX_AGENT_BADGE: Joi.string()
    .empty('')
    .default(DEFAULT_VALIDEX_AGENT_BADGE)
    .allow(''),
  VALIDEX_AGENT_CARD_SHA256: Joi.string()
    .hex()
    .length(64)
    .empty('')
    .default(DEFAULT_VALIDEX_AGENT_CARD_SHA256),
});
