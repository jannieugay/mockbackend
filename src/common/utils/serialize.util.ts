import { Prisma } from '@prisma/client';

export function serializeValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'bigint') {
    return value <= BigInt(Number.MAX_SAFE_INTEGER) &&
      value >= BigInt(Number.MIN_SAFE_INTEGER)
      ? Number(value)
      : value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Prisma.Decimal.isDecimal(value)) {
    return Number(value.toString());
  }

  if (Array.isArray(value)) {
    return value.map(serializeValue);
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // Handle Decimal-like objects from mock or serialized Prisma outputs
    if (
      typeof obj.toFixed === 'function' &&
      typeof obj.toString === 'function' &&
      's' in obj &&
      'e' in obj &&
      'd' in obj
    ) {
      return Number(obj.toString());
    }

    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      result[k] = serializeValue(v);
    }
    return result;
  }

  return value;
}
