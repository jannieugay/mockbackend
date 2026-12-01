import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdatePaymentStatusDto {
  @ApiProperty({
    enum: ['paid', 'failed', 'refunded'],
    example: 'paid',
  })
  @IsIn(['paid', 'failed', 'refunded'])
  status_name: 'paid' | 'failed' | 'refunded';
}
