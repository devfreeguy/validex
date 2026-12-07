const SCALE = 1_000_000n;

/**
 * Converts a price in atomic USDC (millionths of a dollar) to microCCD at a
 * fixed, configured rate of CCD per US dollar. Integer arithmetic only, rounded
 * up so a price is never under charged. Testnet CCD has no market value, so no
 * price feed is involved.
 */
export function usdAtomicToMicroCcd(
  usdAtomic: string,
  ccdPerUsd: string,
): string {
  if (!/^\d+(\.\d{1,6})?$/.test(ccdPerUsd)) {
    throw new Error(`Invalid CCD per USD rate: ${ccdPerUsd}`);
  }
  const [whole, fraction = ''] = ccdPerUsd.split('.');
  const rate = BigInt(whole) * SCALE + BigInt(fraction.padEnd(6, '0'));
  if (rate === 0n) throw new Error('The CCD per USD rate must be above zero');
  return ((BigInt(usdAtomic) * rate + SCALE - 1n) / SCALE).toString();
}
