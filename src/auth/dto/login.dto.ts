import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'jason.anderson@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Customer@123456' })
  @IsString()
  @IsNotEmpty()
  password: string;
}
