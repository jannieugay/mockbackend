import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MovementType, Prisma, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto';
import { QueryInventoryMovementsDto } from './dto/query-inventory-movements.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllMovements(query: QueryInventoryMovementsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.InventoryMovementWhereInput = {};

    if (query.product_id !== undefined) {
      where.product_id = BigInt(query.product_id);
    }
    if (query.order_id !== undefined) {
      where.order_id = BigInt(query.order_id);
    }
    if (query.movement_type) {
      where.movement_type = query.movement_type;
    }

    const [items, total] = await Promise.all([
      this.prisma.inventoryMovement.findMany({
        where,
        include: {
          product: {
            select: {
              product_id: true,
              sku: true,
              product_name: true,
              stock_quantity: true,
            },
          },
          order: { select: { order_id: true, order_number: true } },
          creator: {
            select: {
              user_id: true,
              first_name: true,
              last_name: true,
              email: true,
            },
          },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.inventoryMovement.count({ where }),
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

  async recordMovement(
    adminUserId: bigint,
    dto: CreateInventoryMovementDto,
  ) {
    if (
      (dto.movement_type === MovementType.stock_in ||
        dto.movement_type === MovementType.return) &&
      dto.quantity_change <= 0
    ) {
      throw new BadRequestException(
        `quantity_change must be positive for "${dto.movement_type}"`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const productId = BigInt(dto.product_id);
      const product = await tx.product.findUnique({
        where: { product_id: productId },
      });
      if (!product) {
        throw new NotFoundException('Product not found');
      }

      const newStock = product.stock_quantity + dto.quantity_change;
      if (newStock < 0) {
        throw new BadRequestException(
          `Adjustment would result in negative stock (current: ${product.stock_quantity})`,
        );
      }

      let nextStatus = product.status;
      if (product.status !== ProductStatus.inactive) {
        nextStatus =
          newStock === 0 ? ProductStatus.out_of_stock : ProductStatus.active;
      }

      const updatedProduct = await tx.product.update({
        where: { product_id: productId },
        data: {
          stock_quantity: newStock,
          status: nextStatus,
        },
      });

      const movement = await tx.inventoryMovement.create({
        data: {
          product_id: productId,
          created_by: adminUserId,
          movement_type: dto.movement_type,
          quantity_change: dto.quantity_change,
          notes: dto.notes?.trim() ?? null,
        },
      });

      return {
        movement,
        product: {
          product_id: updatedProduct.product_id,
          sku: updatedProduct.sku,
          product_name: updatedProduct.product_name,
          stock_quantity: updatedProduct.stock_quantity,
          status: updatedProduct.status,
        },
      };
    });
  }
}
