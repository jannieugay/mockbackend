import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CancelOrderDto {
  @ApiPropertyOptional({ example: 'Ordered wrong item' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  remarks?: string;
}
