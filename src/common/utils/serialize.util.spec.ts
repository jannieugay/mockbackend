import { Prisma } from '@prisma/client';
import { serializeValue } from './serialize.util';

describe('serializeValue', () => {
  it('converts BigInt values to numbers when within safe integer range', () => {
    expect(serializeValue(1n)).toBe(1);
    expect(serializeValue(42n)).toBe(42);
  });

  it('converts BigInt values beyond MAX_SAFE_INTEGER to strings', () => {
    const huge = BigInt(Number.MAX_SAFE_INTEGER) + 10n;
    expect(serializeValue(huge)).toBe(huge.toString());
  });

  it('converts Date instances to ISO strings and Prisma.Decimal to numbers', () => {
    const date = new Date('2026-10-15T08:00:00.000Z');
    const decimal = new Prisma.Decimal('149.50');

    expect(
      serializeValue({
        user_id: 1n,
        price: decimal,
        created_at: date,
        nested: [{ id: 5n }],
      }),
    ).toEqual({
      user_id: 1,
      price: 149.5,
      created_at: '2026-10-15T08:00:00.000Z',
      nested: [{ id: 5 }],
    });
  });
});
