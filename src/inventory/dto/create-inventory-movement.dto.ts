import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MovementType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';

export class CreateInventoryMovementDto {
  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  product_id: number;

  @ApiProperty({
    enum: [MovementType.stock_in, MovementType.adjustment, MovementType.return],
    example: MovementType.stock_in,
  })
  @IsIn([MovementType.stock_in, MovementType.adjustment, MovementType.return])
  movement_type: 'stock_in' | 'adjustment' | 'return';

  @ApiProperty({
    description:
      'Positive for stock_in/return; positive or negative non-zero integer for adjustment',
    example: 25,
  })
  @Type(() => Number)
  @IsInt()
  @NotEquals(0)
  quantity_change: number;

  @ApiPropertyOptional({ example: 'Restocked from campus supplier batch #4' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  notes?: string;
}
