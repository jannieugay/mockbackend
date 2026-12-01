import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { UpdatePaymentStatusDto } from './dto/update-payment-status.dto';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async recordPayment(
    userId: bigint,
    orderId: bigint,
    dto: RecordPaymentDto,
  ) {
    if (dto.payment_method !== 'cod' && !dto.payment_reference?.trim()) {
      throw new BadRequestException(
        `payment_reference is required for "${dto.payment_method}" payments`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { order_id: orderId, user_id: userId },
        include: { order_status: true, payment: true },
      });

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      if (order.order_status.status_name === 'cancelled') {
        throw new BadRequestException(
          'Cannot record payment for a cancelled order',
        );
      }

      if (order.payment) {
        throw new ConflictException(
          'A payment record already exists for this order',
        );
      }

      const method = await tx.paymentMethod.findUnique({
        where: { method_name: dto.payment_method },
      });
      if (!method) {
        throw new NotFoundException(
          `Payment method "${dto.payment_method}" is not supported`,
        );
      }

      const pendingStatus = await tx.paymentStatus.findUnique({
        where: { status_name: 'pending' },
      });
      if (!pendingStatus) {
        throw new InternalServerErrorException(
          'Payment status "pending" is not seeded',
        );
      }

      return tx.payment.create({
        data: {
          order_id: orderId,
          payment_method_id: method.payment_method_id,
          payment_status_id: pendingStatus.payment_status_id,
          amount: order.total_amount,
          payment_reference: dto.payment_reference?.trim() ?? null,
        },
        include: {
          payment_method: true,
          payment_status: true,
        },
      });
    });
  }

  async getOrderPayment(actor: AuthenticatedUser, orderId: bigint) {
    const where: Prisma.OrderWhereInput =
      actor.role_name === 'admin'
        ? { order_id: orderId }
        : { order_id: orderId, user_id: actor.user_id };

    const order = await this.prisma.order.findFirst({
      where,
      include: {
        payment: {
          include: {
            payment_method: true,
            payment_status: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (!order.payment) {
      throw new NotFoundException('No payment has been recorded for this order');
    }

    return order.payment;
  }

  async updatePaymentStatus(paymentId: bigint, dto: UpdatePaymentStatusDto) {
    const existing = await this.prisma.payment.findUnique({
      where: { payment_id: paymentId },
      include: { payment_status: true },
    });
    if (!existing) {
      throw new NotFoundException('Payment not found');
    }

    const targetStatus = await this.prisma.paymentStatus.findUnique({
      where: { status_name: dto.status_name },
    });
    if (!targetStatus) {
      throw new NotFoundException(
        `Payment status "${dto.status_name}" not found`,
      );
    }

    const currentStatus = existing.payment_status.status_name;
    if (dto.status_name === 'refunded' && currentStatus !== 'paid') {
      throw new BadRequestException(
        'Only a "paid" payment can be marked as "refunded"',
      );
    }

    return this.prisma.payment.update({
      where: { payment_id: paymentId },
      data: {
        payment_status_id: targetStatus.payment_status_id,
        paid_at:
          dto.status_name === 'paid'
            ? existing.paid_at ?? new Date()
            : dto.status_name === 'failed'
              ? null
              : existing.paid_at,
      },
      include: {
        payment_method: true,
        payment_status: true,
        order: { select: { order_id: true, order_number: true } },
      },
    });
  }
}
