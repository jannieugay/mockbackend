import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MovementType, Prisma, ProductStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CheckoutDto } from './dto/checkout.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';

const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

interface ResolvedAddressSnapshot {
  recipient_name: string;
  phone_number: string;
  address_line: string;
  barangay: string | null;
  city: string;
  province: string;
  postal_code: string | null;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private generateOrderNumber(): string {
    const now = new Date();
    const datePart = [
      now.getUTCFullYear(),
      String(now.getUTCMonth() + 1).padStart(2, '0'),
      String(now.getUTCDate()).padStart(2, '0'),
    ].join('');
    const randomPart = randomBytes(3).toString('hex').toUpperCase();
    return `CC-${datePart}-${randomPart}`;
  }

  private async resolveShippingAddress(
    tx: Prisma.TransactionClient,
    userId: bigint,
    dto: CheckoutDto,
  ): Promise<ResolvedAddressSnapshot> {
    if (dto.address_id !== undefined) {
      const saved = await tx.address.findFirst({
        where: { address_id: BigInt(dto.address_id), user_id: userId },
      });
      if (!saved) {
        throw new NotFoundException('Saved delivery address not found');
      }
      return {
        recipient_name: saved.recipient_name,
        phone_number: saved.phone_number,
        address_line: saved.address_line,
        barangay: saved.barangay,
        city: saved.city,
        province: saved.province,
        postal_code: saved.postal_code,
      };
    }

    if (
      dto.recipient_name &&
      dto.phone_number &&
      dto.address_line &&
      dto.city &&
      dto.province
    ) {
      return {
        recipient_name: dto.recipient_name.trim(),
        phone_number: dto.phone_number.trim(),
        address_line: dto.address_line.trim(),
        barangay: dto.barangay?.trim() ?? null,
        city: dto.city.trim(),
        province: dto.province.trim(),
        postal_code: dto.postal_code?.trim() ?? null,
      };
    }

    const defaultAddress = await tx.address.findFirst({
      where: { user_id: userId },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
    });
    if (defaultAddress) {
      return {
        recipient_name: defaultAddress.recipient_name,
        phone_number: defaultAddress.phone_number,
        address_line: defaultAddress.address_line,
        barangay: defaultAddress.barangay,
        city: defaultAddress.city,
        province: defaultAddress.province,
        postal_code: defaultAddress.postal_code,
      };
    }

    throw new BadRequestException(
      'Please provide an address_id or complete shipping address details',
    );
  }

  private async restoreOrderStock(
    tx: Prisma.TransactionClient,
    orderId: bigint,
    actorUserId: bigint,
    notes: string,
  ): Promise<void> {
    const orderItems = await tx.orderItem.findMany({
      where: { order_id: orderId },
    });

    for (const item of orderItems) {
      const updatedProduct = await tx.product.update({
        where: { product_id: item.product_id },
        data: { stock_quantity: { increment: item.quantity } },
      });

      if (
        updatedProduct.status === ProductStatus.out_of_stock &&
        updatedProduct.stock_quantity > 0
      ) {
        await tx.product.update({
          where: { product_id: item.product_id },
          data: { status: ProductStatus.active },
        });
      }

      await tx.inventoryMovement.create({
        data: {
          product_id: item.product_id,
          order_id: orderId,
          created_by: actorUserId,
          movement_type: MovementType.return,
          quantity_change: item.quantity,
          notes,
        },
      });
    }
  }

  async checkout(userId: bigint, dto: CheckoutDto) {
    const flatShippingFee = Number(
      this.configService.get<number>('FLAT_SHIPPING_FEE', 50),
    );
    const freeShippingThreshold = Number(
      this.configService.get<number>('FREE_SHIPPING_THRESHOLD', 1000),
    );

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { user_id: userId },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      const pendingStatus = await tx.orderStatus.findUnique({
        where: { status_name: 'pending' },
      });
      if (!pendingStatus) {
        throw new InternalServerErrorException(
          'Order status "pending" is not seeded',
        );
      }

      const cart = await tx.cart.findUnique({
        where: { user_id: userId },
        include: {
          items: {
            include: { product: true },
          },
        },
      });

      if (!cart || cart.items.length === 0) {
        throw new BadRequestException('Your shopping cart is empty');
      }

      const shippingAddress = await this.resolveShippingAddress(tx, userId, dto);

      let subtotal = 0;
      const preparedItems: Array<{
        product_id: bigint;
        product_name: string;
        quantity: number;
        unit_price: string;
        subtotal: string;
      }> = [];

      for (const cartItem of cart.items) {
        const product = cartItem.product;
        if (product.status !== ProductStatus.active) {
          throw new BadRequestException(
            `Product "${product.product_name}" is no longer available`,
          );
        }

        const decremented = await tx.product.updateMany({
          where: {
            product_id: product.product_id,
            status: ProductStatus.active,
            stock_quantity: { gte: cartItem.quantity },
          },
          data: {
            stock_quantity: { decrement: cartItem.quantity },
          },
        });

        if (decremented.count === 0) {
          throw new ConflictException(
            `Insufficient stock for "${product.product_name}"`,
          );
        }

        const freshProduct = await tx.product.findUniqueOrThrow({
          where: { product_id: product.product_id },
        });
        if (freshProduct.stock_quantity === 0) {
          await tx.product.update({
            where: { product_id: product.product_id },
            data: { status: ProductStatus.out_of_stock },
          });
        }

        const unitPrice = Number(product.price.toString());
        const lineSubtotal = Number((unitPrice * cartItem.quantity).toFixed(2));
        subtotal += lineSubtotal;

        preparedItems.push({
          product_id: product.product_id,
          product_name: product.product_name,
          quantity: cartItem.quantity,
          unit_price: unitPrice.toFixed(2),
          subtotal: lineSubtotal.toFixed(2),
        });
      }

      subtotal = Number(subtotal.toFixed(2));
      const shippingFee =
        subtotal >= freeShippingThreshold ? 0 : Number(flatShippingFee.toFixed(2));
      const totalAmount = Number((subtotal + shippingFee).toFixed(2));

      const order = await tx.order.create({
        data: {
          user_id: userId,
          order_status_id: pendingStatus.order_status_id,
          order_number: this.generateOrderNumber(),
          customer_name: `${user.first_name} ${user.last_name}`.trim(),
          customer_email: user.email,
          customer_phone: shippingAddress.phone_number,
          subtotal: subtotal.toFixed(2),
          shipping_fee: shippingFee.toFixed(2),
          total_amount: totalAmount.toFixed(2),
          items: {
            create: preparedItems,
          },
          order_address: {
            create: shippingAddress,
          },
          status_history: {
            create: {
              changed_by: userId,
              order_status_id: pendingStatus.order_status_id,
              remarks: 'Order placed',
            },
          },
        },
        include: {
          order_status: true,
          items: true,
          order_address: true,
        },
      });

      await tx.inventoryMovement.createMany({
        data: preparedItems.map((item) => ({
          product_id: item.product_id,
          order_id: order.order_id,
          created_by: userId,
          movement_type: MovementType.sale,
          quantity_change: -item.quantity,
          notes: `Order ${order.order_number}`,
        })),
      });

      await tx.cartItem.deleteMany({
        where: { cart_id: cart.cart_id },
      });

      return order;
    });
  }

  async findAll(actor: AuthenticatedUser, query: QueryOrdersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {};

    if (actor.role_name !== 'admin') {
      where.user_id = actor.user_id;
    } else if (query.user_id !== undefined) {
      where.user_id = BigInt(query.user_id);
    }

    if (query.status) {
      where.order_status = { status_name: query.status };
    }

    if (query.order_number?.trim()) {
      where.order_number = { contains: query.order_number.trim() };
    }

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          order_status: true,
          payment: {
            include: { payment_method: true, payment_status: true },
          },
          _count: { select: { items: true } },
        },
        orderBy: { placed_at: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(actor: AuthenticatedUser, orderId: bigint) {
    const where: Prisma.OrderWhereInput =
      actor.role_name === 'admin'
        ? { order_id: orderId }
        : { order_id: orderId, user_id: actor.user_id };

    const order = await this.prisma.order.findFirst({
      where,
      include: {
        order_status: true,
        items: true,
        order_address: true,
        payment: {
          include: { payment_method: true, payment_status: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return order;
  }

  async getHistory(actor: AuthenticatedUser, orderId: bigint) {
    const where: Prisma.OrderWhereInput =
      actor.role_name === 'admin'
        ? { order_id: orderId }
        : { order_id: orderId, user_id: actor.user_id };

    const order = await this.prisma.order.findFirst({
      where,
      select: { order_id: true, order_number: true },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const history = await this.prisma.orderStatusHistory.findMany({
      where: { order_id: orderId },
      include: {
        order_status: true,
        changer: {
          select: {
            user_id: true,
            first_name: true,
            last_name: true,
            role: { select: { role_name: true } },
          },
        },
      },
      orderBy: { created_at: 'asc' },
    });

    return {
      order_id: order.order_id,
      order_number: order.order_number,
      history,
    };
  }

  async updateStatus(
    adminUserId: bigint,
    orderId: bigint,
    dto: UpdateOrderStatusDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { order_id: orderId },
        include: { order_status: true },
      });
      if (!order) {
        throw new NotFoundException('Order not found');
      }

      const currentStatus = order.order_status.status_name;
      const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? [];
      if (!allowedNext.includes(dto.status_name)) {
        throw new BadRequestException(
          `Cannot transition order status from "${currentStatus}" to "${dto.status_name}"`,
        );
      }

      const targetStatus = await tx.orderStatus.findUnique({
        where: { status_name: dto.status_name },
      });
      if (!targetStatus) {
        throw new NotFoundException(
          `Order status "${dto.status_name}" not found`,
        );
      }

      const updated = await tx.order.update({
        where: { order_id: orderId },
        data: { order_status_id: targetStatus.order_status_id },
        include: {
          order_status: true,
          items: true,
          order_address: true,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          order_id: orderId,
          changed_by: adminUserId,
          order_status_id: targetStatus.order_status_id,
          remarks:
            dto.remarks?.trim() ?? `Status updated to ${dto.status_name}`,
        },
      });

      if (dto.status_name === 'cancelled') {
        await this.restoreOrderStock(
          tx,
          orderId,
          adminUserId,
          `Order ${order.order_number} cancelled by admin`,
        );
      }

      return updated;
    });
  }

  async cancelOwnOrder(
    userId: bigint,
    orderId: bigint,
    dto?: CancelOrderDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { order_id: orderId, user_id: userId },
        include: { order_status: true },
      });
      if (!order) {
        throw new NotFoundException('Order not found');
      }

      if (order.order_status.status_name !== 'pending') {
        throw new BadRequestException(
          'Only orders with "pending" status can be cancelled by the customer',
        );
      }

      const cancelledStatus = await tx.orderStatus.findUnique({
        where: { status_name: 'cancelled' },
      });
      if (!cancelledStatus) {
        throw new InternalServerErrorException(
          'Order status "cancelled" is not seeded',
        );
      }

      const updated = await tx.order.update({
        where: { order_id: orderId },
        data: { order_status_id: cancelledStatus.order_status_id },
        include: {
          order_status: true,
          items: true,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          order_id: orderId,
          changed_by: userId,
          order_status_id: cancelledStatus.order_status_id,
          remarks: dto?.remarks?.trim() || 'Cancelled by customer',
        },
      });

      await this.restoreOrderStock(
        tx,
        orderId,
        userId,
        `Order ${order.order_number} cancelled by customer`,
      );

      return updated;
    });
  }
}
