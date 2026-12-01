import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CategoryStatus } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'School Supplies' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  category_name: string;

  @ApiPropertyOptional({
    example: 'Notebooks, pens, highlighters, folders, and classroom essentials.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    enum: CategoryStatus,
    default: CategoryStatus.active,
  })
  @IsOptional()
  @IsEnum(CategoryStatus)
  status?: CategoryStatus;
}
