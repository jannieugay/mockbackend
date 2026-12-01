import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe';
import { ChangePasswordDto } from './dto/change-password.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @Roles('customer', 'admin')
  @ApiOperation({ summary: 'View my own profile' })
  getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMyProfile(user.user_id);
  }

  @Patch('me')
  @Roles('customer', 'admin')
  @ApiOperation({ summary: 'Update own name or email' })
  updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateMyProfile(user.user_id, dto);
  }

  @Patch('me/password')
  @Roles('customer', 'admin')
  @ApiOperation({ summary: 'Change own password (requires current password)' })
  changeMyPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.usersService.changeMyPassword(user.user_id, dto);
  }

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'List users with search and filters (Admin)' })
  findAll(@Query() query: QueryUsersDto) {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'View one user (Admin)' })
  findOne(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.usersService.findOne(id);
  }

  @Patch(':id/status')
  @Roles('admin')
  @ApiOperation({
    summary: 'Set account_status (active, inactive, suspended) (Admin)',
  })
  updateStatus(
    @Param('id', ParseBigIntPipe) id: bigint,
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateStatus(id, admin.user_id, dto);
  }
}
