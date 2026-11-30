/**
 * Concordium testnet only. PRD-01 moves these endpoints into
 * ConcordiumConfigService; until then this is the one place they are defined.
 */
export const CONCORDIUM_NETWORK = 'testnet';

export const CONCORDIUM_REGISTRY_URL =
  'https://agent-registry-mcp.concordium.com';

export const CONCORDIUM_INDEXER_URL =
  'https://agent-registry-indexer.concordium.com';

/** Public, human-checkable verdict for one badge. */
export function badgeCheckUrl(badge: string): string {
  return `${CONCORDIUM_REGISTRY_URL}/v1/check-badge/${encodeURIComponent(badge)}?network=${CONCORDIUM_NETWORK}`;
}
