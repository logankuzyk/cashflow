import { describe, expect, it } from 'vitest';

import { amountsAreOppositeTransferLegs } from '@src/services/transfer.service.js';

describe('amountsAreOppositeTransferLegs', () => {
  it('accepts exact opposite amounts', () => {
    expect(amountsAreOppositeTransferLegs(-500, 500)).toBe(true);
    expect(amountsAreOppositeTransferLegs(250.12, -250.12)).toBe(true);
  });

  it('accepts small absolute drift within minimum tolerance', () => {
    expect(amountsAreOppositeTransferLegs(-500, 499.97)).toBe(true);
    expect(amountsAreOppositeTransferLegs(-500, 497)).toBe(false);
  });

  it('accepts larger drift proportional to magnitude', () => {
    expect(amountsAreOppositeTransferLegs(-10_000, 9999.5)).toBe(true);
  });

  it('rejects same-sign legs', () => {
    expect(amountsAreOppositeTransferLegs(-500, -500)).toBe(false);
    expect(amountsAreOppositeTransferLegs(500, 500)).toBe(false);
  });
});
