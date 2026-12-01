import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  category_id: number;

  @ApiProperty({ example: 'CC-SUP-003' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  sku: string;

  @ApiProperty({ example: 'Scientific Calculator FX-991' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  product_name: string;

  @ApiPropertyOptional({
    example: 'Dual-power engineering scientific calculator with 552 functions.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 1250.0, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiPropertyOptional({ example: 30, minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stock_quantity?: number;

  @ApiPropertyOptional({
    enum: ProductStatus,
    default: ProductStatus.active,
  })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;
}
