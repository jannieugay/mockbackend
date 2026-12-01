import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({ enum: AccountStatus, example: AccountStatus.suspended })
  @IsEnum(AccountStatus)
  account_status: AccountStatus;
}
