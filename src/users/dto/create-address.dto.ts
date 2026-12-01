import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateAddressDto {
  @ApiPropertyOptional({ example: 'Campus Dorm' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  address_label?: string;

  @ApiProperty({ example: 'Jason Clark Anderson' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  recipient_name: string;

  @ApiProperty({ example: '+639171234567' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone_number: string;

  @ApiProperty({ example: 'Room 204, University Residence Hall' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address_line: string;

  @ApiPropertyOptional({ example: 'Ampayon' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  barangay?: string;

  @ApiProperty({ example: 'Butuan City' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  city: string;

  @ApiProperty({ example: 'Agusan del Norte' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  province: string;

  @ApiPropertyOptional({ example: '8600' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postal_code?: string;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}
