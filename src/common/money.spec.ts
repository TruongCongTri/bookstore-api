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

  it('are refused for a code that is not three letters', () => {
    expect(() => minorUnits('US')).toThrow(RangeError);
  });
});
