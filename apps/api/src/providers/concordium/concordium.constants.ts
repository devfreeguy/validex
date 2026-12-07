import {
  DEFAULT_CONCORDIUM_INDEXER_URL,
  DEFAULT_CONCORDIUM_REGISTRY_URL,
} from '@/config/concordium.config';

/** Concordium testnet only. Endpoint overrides live in ConcordiumConfigService. */
export const CONCORDIUM_NETWORK = 'testnet';

export const CONCORDIUM_REGISTRY_URL = DEFAULT_CONCORDIUM_REGISTRY_URL;

export const CONCORDIUM_INDEXER_URL = DEFAULT_CONCORDIUM_INDEXER_URL;

/** Public, human-checkable verdict for one badge. */
export function badgeCheckUrl(badge: string): string {
  return `${CONCORDIUM_REGISTRY_URL}/v1/check-badge/${encodeURIComponent(badge)}?network=${CONCORDIUM_NETWORK}`;
}
