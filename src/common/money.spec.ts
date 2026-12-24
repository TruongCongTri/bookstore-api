import { minorUnits } from './money';

describe('The minor units of a currency', () => {
  it.each([
    ['VND', 0],
    ['USD', 2],
    ['JPY', 0],
    ['KWD', 3],
  ])('are %s: %i digits after the point', (currency, digits) => {
    expect(minorUnits(currency)).toBe(digits);
  });

  // Intl would format VDN, a typo for VND, with 2 digits: amounts 100 times too large.
  it.each(['US', 'VDN'])(
    'are refused for %s, which no currency has',
    (code) => {
      expect(() => minorUnits(code)).toThrow(RangeError);
    },
  );
});
