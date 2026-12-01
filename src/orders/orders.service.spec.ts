import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: { $transaction: jest.Mock };
  let configService: { get: jest.Mock };

  beforeEach(() => {
    prisma = { $transaction: jest.fn() };
    configService = {
      get: jest.fn((key: string, defaultValue: number) => {
        if (key === 'FLAT_SHIPPING_FEE') return 50;
        if (key === 'FREE_SHIPPING_THRESHOLD') return 1000;
        return defaultValue;
      }),
    };
    service = new OrdersService(
      prisma as unknown as PrismaService,
      configService as unknown as ConfigService,
    );
  });

  it('rejects checkout when cart is empty', async () => {
    prisma.$transaction.mockImplementation(async (fn) => {
      const tx = {
        user: { findUnique: jest.fn().mockResolvedValue({ user_id: 1n }) },
        orderStatus: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ order_status_id: 1n, status_name: 'pending' }),
        },
        cart: {
          findUnique: jest.fn().mockResolvedValue({ cart_id: 1n, items: [] }),
        },
      };
      return fn(tx);
    });

    await expect(service.checkout(1n, { address_id: 1 })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('throws ConflictException when stock is insufficient during checkout', async () => {
    prisma.$transaction.mockImplementation(async (fn) => {
      const tx = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            user_id: 1n,
            first_name: 'Jason',
            last_name: 'Anderson',
            email: 'jason@example.com',
          }),
        },
        orderStatus: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ order_status_id: 1n, status_name: 'pending' }),
        },
        cart: {
          findUnique: jest.fn().mockResolvedValue({
            cart_id: 1n,
            items: [
              {
                quantity: 5,
                product: {
                  product_id: 10n,
                  product_name: 'Notebook',
                  status: ProductStatus.active,
                  price: new Prisma.Decimal('85.00'),
                  stock_quantity: 2,
                },
              },
            ],
          }),
        },
        address: {
          findFirst: jest.fn().mockResolvedValue({
            recipient_name: 'Jason Anderson',
            phone_number: '+639171234567',
            address_line: 'Room 204',
            barangay: 'Ampayon',
            city: 'Butuan City',
            province: 'Agusan del Norte',
            postal_code: '8600',
          }),
        },
        product: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
      };
      return fn(tx);
    });

    await expect(service.checkout(1n, { address_id: 1 })).rejects.toThrow(
      ConflictException,
    );
  });

  it('rejects invalid order status transitions', async () => {
    prisma.$transaction.mockImplementation(async (fn) => {
      const tx = {
        order: {
          findUnique: jest.fn().mockResolvedValue({
            order_id: 1n,
            order_status: { status_name: 'pending' },
          }),
        },
      };
      return fn(tx);
    });

    await expect(
      service.updateStatus(99n, 1n, { status_name: 'delivered' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents customer from cancelling a non-pending order', async () => {
    prisma.$transaction.mockImplementation(async (fn) => {
      const tx = {
        order: {
          findFirst: jest.fn().mockResolvedValue({
            order_id: 1n,
            order_status: { status_name: 'shipped' },
          }),
        },
      };
      return fn(tx);
    });

    await expect(service.cancelOwnOrder(1n, 1n)).rejects.toThrow(
      BadRequestException,
    );
  });
});
