import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock };
    role: { findUnique: jest.Mock };
    cart: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let jwtService: { sign: jest.Mock };
  let configService: { get: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn() },
      role: { findUnique: jest.fn() },
      cart: { create: jest.fn() },
      $transaction: jest.fn(),
    };
    jwtService = { sign: jest.fn().mockReturnValue('mock.jwt.token') };
    configService = { get: jest.fn().mockReturnValue('1h') };

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );
  });

  describe('register', () => {
    it('rejects registration when privacy_consent is explicitly false', async () => {
      await expect(
        service.register({
          first_name: 'Jason',
          last_name: 'Anderson',
          email: 'jason@example.com',
          password: 'Password123!',
          privacy_consent: false,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects duplicate email with ConflictException', async () => {
      prisma.user.findUnique.mockResolvedValue({ user_id: 1n });

      await expect(
        service.register({
          first_name: 'Jason',
          last_name: 'Anderson',
          email: 'jason@example.com',
          password: 'Password123!',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('hashes password, forces customer role, creates cart, and signs JWT', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findUnique.mockResolvedValue({
        role_id: 1n,
        role_name: 'customer',
      });

      const createdUser = {
        user_id: 10n,
        first_name: 'Jason',
        last_name: 'Anderson',
        email: 'jason@example.com',
        account_status: 'active',
        created_at: new Date('2026-12-01T00:00:00.000Z'),
        role: { role_name: 'customer' },
      };

      prisma.$transaction.mockImplementation(async (fn) => {
        const tx = {
          user: { create: jest.fn().mockResolvedValue(createdUser) },
          cart: { create: jest.fn().mockResolvedValue({ cart_id: 1n }) },
        };
        return fn(tx);
      });

      const result = await service.register({
        first_name: 'Jason',
        last_name: 'Anderson',
        email: 'JASON@example.com',
        password: 'Password123!',
      });

      expect(result.access_token).toBe('mock.jwt.token');
      expect(result.user.role).toBe('customer');
      expect(result.user.email).toBe('jason@example.com');
      expect(jwtService.sign).toHaveBeenCalledWith({
        sub: '10',
        role_name: 'customer',
      });
    });
  });

  describe('login', () => {
    it('throws UnauthorizedException for wrong password', async () => {
      const hash = await bcrypt.hash('CorrectPass123!', 10);
      prisma.user.findUnique.mockResolvedValue({
        user_id: 1n,
        email: 'jason@example.com',
        password_hash: hash,
        account_status: 'active',
        role: { role_name: 'customer' },
      });

      await expect(
        service.login({
          email: 'jason@example.com',
          password: 'WrongPassword!',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws ForbiddenException for suspended accounts', async () => {
      const hash = await bcrypt.hash('CorrectPass123!', 10);
      prisma.user.findUnique.mockResolvedValue({
        user_id: 1n,
        email: 'jason@example.com',
        password_hash: hash,
        account_status: 'suspended',
        role: { role_name: 'customer' },
      });

      await expect(
        service.login({
          email: 'jason@example.com',
          password: 'CorrectPass123!',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
