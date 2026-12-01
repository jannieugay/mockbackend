import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AppRole } from '../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  role_name: AppRole;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (!payload?.sub || !/^\d+$/.test(payload.sub)) {
      throw new UnauthorizedException('Access token is missing or invalid');
    }

    const user = await this.prisma.user.findUnique({
      where: { user_id: BigInt(payload.sub) },
      include: { role: true },
    });

    if (!user || user.account_status !== 'active') {
      throw new UnauthorizedException(
        user && user.account_status !== 'active'
          ? 'Your account is inactive or suspended'
          : 'Access token is missing or invalid',
      );
    }

    return {
      user_id: user.user_id,
      email: user.email,
      role_name: user.role.role_name as AppRole,
      account_status: user.account_status,
    };
  }
}
