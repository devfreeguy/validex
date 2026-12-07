import { usdAtomicToMicroCcd } from './ccd-price.util';
import { TIER_PRICE_ATOMIC } from './x402.constants';

describe('usdAtomicToMicroCcd', () => {
  it('prices all eight tiers at the default rate', () => {
    expect(
      Object.fromEntries(
        Object.entries(TIER_PRICE_ATOMIC).map(([tier, atomic]) => [
          tier,
          usdAtomicToMicroCcd(atomic, '100'),
        ]),
      ),
    ).toEqual({
      security: '5000000',
      trust: '5000000',
      web: '6000000',
      engineering: '8000000',
      ai: '15000000',
      compare: '15000000',
      quick: '20000000',
      full: '35000000',
    });
  });

  it('takes a fractional rate and rounds up to a whole microCCD', () => {
    expect(usdAtomicToMicroCcd('50000', '222.5')).toBe('11125000');
    expect(usdAtomicToMicroCcd('1', '0.5')).toBe('1');
  });

  it.each(['0', '-1', '1e3', '', 'abc', '1.1234567'])(
    'refuses the rate %p',
    (rate) => {
      expect(() => usdAtomicToMicroCcd('50000', rate)).toThrow();
    },
  );
});
