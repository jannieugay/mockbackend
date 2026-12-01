import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class RecordPaymentDto {
  @ApiProperty({
    enum: ['cod', 'gcash', 'maya', 'bank_transfer', 'card'],
    example: 'gcash',
  })
  @IsIn(['cod', 'gcash', 'maya', 'bank_transfer', 'card'])
  payment_method: string;

  @ApiPropertyOptional({
    description: 'Reference number issued by payment channel (required for non-COD)',
    example: 'GCASH-20261201-987654',
  })
  @ValidateIf((o: RecordPaymentDto) => o.payment_method !== 'cod')
  @IsString()
  @IsOptional()
  @MaxLength(150)
  payment_reference?: string;
}
