import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class ParseBigIntPipe implements PipeTransform<string, bigint> {
  transform(value: string): bigint {
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException('ID parameter must be a positive integer');
    }
    const parsed = BigInt(value);
    if (parsed <= 0n) {
      throw new BadRequestException('ID parameter must be greater than zero');
    }
    return parsed;
  }
}
