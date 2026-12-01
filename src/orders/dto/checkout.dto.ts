import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
  IsNotEmpty,
} from 'class-validator';

export class CheckoutDto {
  @ApiPropertyOptional({
    description:
      'ID of a saved delivery address owned by the customer. Optional if inline shipping fields or a default address are used.',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  address_id?: number;

  @ApiPropertyOptional({ example: 'Jason Clark Anderson' })
  @ValidateIf((o: CheckoutDto) => !o.address_id && o.address_line !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  recipient_name?: string;

  @ApiPropertyOptional({ example: '+639171234567' })
  @ValidateIf((o: CheckoutDto) => !o.address_id && o.address_line !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone_number?: string;

  @ApiPropertyOptional({ example: 'Room 204, University Residence Hall' })
  @ValidateIf((o: CheckoutDto) => !o.address_id && o.recipient_name !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address_line?: string;

  @ApiPropertyOptional({ example: 'Ampayon' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  barangay?: string;

  @ApiPropertyOptional({ example: 'Butuan City' })
  @ValidateIf((o: CheckoutDto) => !o.address_id && o.address_line !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  city?: string;

  @ApiPropertyOptional({ example: 'Agusan del Norte' })
  @ValidateIf((o: CheckoutDto) => !o.address_id && o.address_line !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  province?: string;

  @ApiPropertyOptional({ example: '8600' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postal_code?: string;
}
