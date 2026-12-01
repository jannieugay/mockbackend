import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async getDashboardSummary() {
    const lowStockThreshold = Number(
      this.configService.get<number>('LOW_STOCK_THRESHOLD', 10),
    );

    const [
      orderStatuses,
      groupedOrders,
      nonCancelledSales,
      paidPayments,
      totalCustomers,
      lowStockProducts,
      recentOrders,
    ] = await Promise.all([
      this.prisma.orderStatus.findMany({ orderBy: { order_status_id: 'asc' } }),
      this.prisma.order.groupBy({
        by: ['order_status_id'],
        _count: { order_id: true },
      }),
      this.prisma.order.aggregate({
        where: {
          order_status: {
            status_name: { not: 'cancelled' },
          },
        },
        _sum: { total_amount: true },
        _count: { order_id: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          payment_status: { status_name: 'paid' },
        },
        _sum: { amount: true },
      }),
      this.prisma.user.count({
        where: {
          role: { role_name: 'customer' },
          account_status: 'active',
        },
      }),
      this.prisma.product.findMany({
        where: {
          status: { not: ProductStatus.inactive },
          stock_quantity: { lte: lowStockThreshold },
        },
        select: {
          product_id: true,
          sku: true,
          product_name: true,
          stock_quantity: true,
          status: true,
          price: true,
        },
        orderBy: { stock_quantity: 'asc' },
      }),
      this.prisma.order.findMany({
        take: 5,
        orderBy: { placed_at: 'desc' },
        include: {
          order_status: true,
          payment: { include: { payment_status: true, payment_method: true } },
        },
      }),
    ]);

    const countById = new Map<bigint, number>(
      groupedOrders.map((g) => [g.order_status_id, g._count.order_id]),
    );

    const ordersByStatus: Record<string, number> = {};
    for (const st of orderStatuses) {
      ordersByStatus[st.status_name] = countById.get(st.order_status_id) ?? 0;
    }

    return {
      orders_by_status: ordersByStatus,
      sales: {
        active_order_count: nonCancelledSales._count.order_id,
        gross_sales: Number(
          nonCancelledSales._sum.total_amount?.toString() ?? '0',
        ),
        confirmed_paid_revenue: Number(
          paidPayments._sum.amount?.toString() ?? '0',
        ),
      },
      active_customers: totalCustomers,
      low_stock_threshold: lowStockThreshold,
      low_stock_products: lowStockProducts,
      recent_orders: recentOrders,
    };
  }
}
