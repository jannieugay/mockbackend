import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  private static readonly SALT_ROUNDS = 10;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private formatUserProfile(user: {
    user_id: bigint;
    first_name: string;
    last_name: string;
    email: string;
    account_status: string;
    created_at: Date;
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
    };
  }

  private signAccessToken(userId: bigint, roleName: string): string {
    return this.jwtService.sign({
      sub: userId.toString(),
      role_name: roleName,
    });
  }

  async register(dto: RegisterDto) {
    if (dto.privacy_consent === false) {
      throw new BadRequestException(
        'Consent to the Data Privacy notice is required to create an account',
      );
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const customerRole = await this.prisma.role.findUnique({
      where: { role_name: 'customer' },
    });
    if (!customerRole) {
      throw new InternalServerErrorException(
        'Customer role is not seeded in the database',
      );
    }

    const passwordHash = await bcrypt.hash(
      dto.password,
      AuthService.SALT_ROUNDS,
    );

    const user = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          role_id: customerRole.role_id,
          first_name: dto.first_name.trim(),
          last_name: dto.last_name.trim(),
          email: normalizedEmail,
          password_hash: passwordHash,
          account_status: 'active',
        },
        include: { role: true },
      });

      await tx.cart.create({
        data: { user_id: createdUser.user_id },
      });

      return createdUser;
    });

    const expiresIn = this.configService.get<string>('JWT_EXPIRES_IN', '1h');
    const accessToken = this.signAccessToken(user.user_id, user.role.role_name);

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: expiresIn,
      user: this.formatUserProfile(user),
    };
  }

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.password_hash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.account_status !== 'active') {
      throw new ForbiddenException(
        `Account is ${user.account_status}. Please contact an administrator.`,
      );
    }

    const expiresIn = this.configService.get<string>('JWT_EXPIRES_IN', '1h');
    const accessToken = this.signAccessToken(user.user_id, user.role.role_name);

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: expiresIn,
      user: this.formatUserProfile(user),
    };
  }

  async getMe(userId: bigint) {
    const user = await this.prisma.user.findUnique({
      where: { user_id: userId },
      include: { role: true },
    });
    if (!user) {
      throw new UnauthorizedException('Access token is missing or invalid');
    }
    return this.formatUserProfile(user);
  }
}
