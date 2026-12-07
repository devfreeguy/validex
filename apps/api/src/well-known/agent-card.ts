import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * The registered agent card as raw bytes. Never parse and re-serialise it:
 * its SHA-256 is recorded on chain. Written by
 * scripts/concordium/register-agent.mjs and copied into dist/ by
 * nest-cli.json's assets glob.
 */
export function loadAgentCard(): Buffer {
  return readFileSync(join(__dirname, 'assets', 'agent-card.json'));
}
