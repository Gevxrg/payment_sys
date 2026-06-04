import { calculateFee } from '../src/services/invoiceService';

describe('calculateFee', () => {
  it('computes 2.5% of 10000 as 250', () => {
    expect(calculateFee(10000, 2.5)).toBe(250);
  });

  it('computes 1% of 9999 as 100 (rounds 99.99 → 100)', () => {
    expect(calculateFee(9999, 1)).toBe(100);
  });

  it('computes 0% fee as 0', () => {
    expect(calculateFee(5000, 0)).toBe(0);
  });

  it('computes 100% fee equal to full amount', () => {
    expect(calculateFee(123, 100)).toBe(123);
  });

  it('never returns a negative fee', () => {
    expect(calculateFee(0, 2.5)).toBe(0);
  });

  it('rounds to nearest integer (no float leakage)', () => {
    const fee = calculateFee(1000, 1 / 3);
    expect(Number.isInteger(fee)).toBe(true);
  });
});
