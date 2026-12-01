import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateOrderStatusDto {
  @ApiProperty({
    enum: [
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
    ],
    example: 'confirmed',
  })
  @IsIn([
    'pending',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
  ])
  status_name: string;

  @ApiPropertyOptional({ example: 'Verified payment and confirmed order' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;
}
