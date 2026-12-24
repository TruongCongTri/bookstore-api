/**
 * How many minor units a currency has: 0 for VND and JPY, 2 for USD, 3 for KWD. Amounts are stored as a
 * whole number of minor units, so 120.000 ₫ is 120000 and $12.50 is 1250.
 *
 * The digits are Intl's (CLDR's), which for a few currencies are fewer than ISO 4217's: IDR, HUF and COP
 * get 0 instead of 2, IQD 0 instead of 3. Check a currency against the payment provider before selling
 * in it.
 */
export function minorUnits(currency: string): number {
  if (!Intl.supportedValuesOf('currency').includes(currency)) {
    throw new RangeError(`Unknown currency code: ${currency}`);
  }
  const { maximumFractionDigits } = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).resolvedOptions();
  if (maximumFractionDigits === undefined) {
    throw new RangeError(`No minor units known for ${currency}`);
  }
  return maximumFractionDigits;
}
