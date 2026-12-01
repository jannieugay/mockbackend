import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private formatUser(user: {
    user_id: bigint;
    first_name: string;
    last_name: string;
    email: string;
    account_status: string;
    created_at: Date;
    updated_at: Date;
    role: { role_name: string };
  }) {
    return {
      user_id: user.user_id,
      first_name: user.first_name,
      last_name: user.last_name,
      email: user.email,
      role: user.role.role_name,
      account_status: user.account_status,
      created_at: user.created_at,
      updated_at: user.updated_at,
    };
  }

  async getMyProfile(userId: bigint) {
    const user = await this.prisma.user.findUnique({
      where: { user_id: userId },
      include: { role: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      user_id: user.user_id,
      first_name: user.first_name,
      last_name: user.last_name,
      email: user.email,
      role: user.role.role_name,
      account_status: user.account_status,
      created_at: user.created_at,
    };
  }

  async updateMyProfile(userId: bigint, dto: UpdateProfileDto) {
    const data: Prisma.UserUpdateInput = {};

    if (dto.first_name !== undefined) {
      data.first_name = dto.first_name.trim();
    }
    if (dto.last_name !== undefined) {
      data.last_name = dto.last_name.trim();
    }
    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      const existing = await this.prisma.user.findFirst({
        where: {
          email: normalizedEmail,
          NOT: { user_id: userId },
        },
      });
      if (existing) {
        throw new ConflictException('Email is already in use');
      }
      data.email = normalizedEmail;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No profile fields provided to update');
    }

    const updated = await this.prisma.user.update({
      where: { user_id: userId },
      data,
      include: { role: true },
    });

    return this.formatUser(updated);
  }

  async changeMyPassword(userId: bigint, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { user_id: userId },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const valid = await bcrypt.compare(dto.current_password, user.password_hash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.current_password === dto.new_password) {
      throw new BadRequestException(
        'New password must be different from your current password',
      );
    }

    const newHash = await bcrypt.hash(dto.new_password, 10);
    await this.prisma.user.update({
      where: { user_id: userId },
      data: { password_hash: newHash },
    });

    return { message: 'Password updated successfully' };
  }

  async findAll(query: QueryUsersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};

    if (query.account_status) {
      where.account_status = query.account_status;
    }

    if (query.role) {
      where.role = { role_name: query.role };
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { first_name: { contains: term } },
        { last_name: { contains: term } },
        { email: { contains: term } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: { role: true },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => this.formatUser(u)),
      meta: {
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(userId: bigint) {
    const user = await this.prisma.user.findUnique({
      where: { user_id: userId },
      include: {
        role: true,
        addresses: { orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }] },
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      ...this.formatUser(user),
      addresses: user.addresses,
    };
  }

  async updateStatus(
    targetUserId: bigint,
    adminUserId: bigint,
    dto: UpdateUserStatusDto,
  ) {
    if (
      targetUserId === adminUserId &&
      dto.account_status !== 'active'
    ) {
      throw new BadRequestException(
        'Administrators cannot deactivate or suspend their own account',
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { user_id: targetUserId },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.user.update({
      where: { user_id: targetUserId },
      data: { account_status: dto.account_status },
      include: { role: true },
    });

    return this.formatUser(updated);
  }
}
