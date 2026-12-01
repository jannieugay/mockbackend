import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MovementType, Prisma, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductImageDto } from './dto/create-product-image.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryProductsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ProductWhereInput = {};

    if (query.status) {
      where.status = query.status;
    } else {
      where.status = { not: ProductStatus.inactive };
    }

    if (query.category_id !== undefined) {
      where.category_id = BigInt(query.category_id);
    }

    if (query.min_price !== undefined || query.max_price !== undefined) {
      if (
        query.min_price !== undefined &&
        query.max_price !== undefined &&
        query.min_price > query.max_price
      ) {
        throw new BadRequestException(
          'min_price cannot be greater than max_price',
        );
      }
      where.price = {};
      if (query.min_price !== undefined) {
        where.price.gte = query.min_price;
      }
      if (query.max_price !== undefined) {
        where.price.lte = query.max_price;
      }
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { product_name: { contains: term } },
        { sku: { contains: term } },
        { description: { contains: term } },
      ];
    }

    let orderBy: Prisma.ProductOrderByWithRelationInput = {
      created_at: 'desc',
    };
    if (query.sort === 'price_asc') {
      orderBy = { price: 'asc' };
    } else if (query.sort === 'price_desc') {
      orderBy = { price: 'desc' };
    } else if (query.sort === 'name_asc') {
      orderBy = { product_name: 'asc' };
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: {
            select: { category_id: true, category_name: true, status: true },
          },
          images: {
            orderBy: [{ is_primary: 'desc' }, { sort_order: 'asc' }],
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.product.count({ where }),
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

  async findOne(productId: bigint) {
    const product = await this.prisma.product.findUnique({
      where: { product_id: productId },
      include: {
        category: {
          select: { category_id: true, category_name: true, status: true },
        },
        images: {
          orderBy: [{ is_primary: 'desc' }, { sort_order: 'asc' }],
        },
      },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  async create(adminUserId: bigint, dto: CreateProductDto) {
    const categoryId = BigInt(dto.category_id);
    const category = await this.prisma.category.findUnique({
      where: { category_id: categoryId },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    const sku = dto.sku.trim();
    const existingSku = await this.prisma.product.findUnique({
      where: { sku },
    });
    if (existingSku) {
      throw new ConflictException('A product with this SKU already exists');
    }

    const stockQty = dto.stock_quantity ?? 0;
    const status =
      dto.status ??
      (stockQty === 0 ? ProductStatus.out_of_stock : ProductStatus.active);

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          category_id: categoryId,
          sku,
          product_name: dto.product_name.trim(),
          description: dto.description?.trim() ?? null,
          price: dto.price.toFixed(2),
          stock_quantity: stockQty,
          status,
        },
        include: {
          category: { select: { category_id: true, category_name: true } },
          images: true,
        },
      });

      if (stockQty > 0) {
        await tx.inventoryMovement.create({
          data: {
            product_id: product.product_id,
            created_by: adminUserId,
            movement_type: MovementType.stock_in,
            quantity_change: stockQty,
            notes: 'Initial stock on product creation',
          },
        });
      }

      return product;
    });
  }

  async update(productId: bigint, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({
      where: { product_id: productId },
    });
    if (!existing) {
      throw new NotFoundException('Product not found');
    }

    if (dto.category_id !== undefined) {
      const category = await this.prisma.category.findUnique({
        where: { category_id: BigInt(dto.category_id) },
      });
      if (!category) {
        throw new NotFoundException('Category not found');
      }
    }

    if (dto.sku !== undefined) {
      const sku = dto.sku.trim();
      const duplicateSku = await this.prisma.product.findFirst({
        where: { sku, NOT: { product_id: productId } },
      });
      if (duplicateSku) {
        throw new ConflictException('A product with this SKU already exists');
      }
    }

    return this.prisma.product.update({
      where: { product_id: productId },
      data: {
        category_id:
          dto.category_id !== undefined ? BigInt(dto.category_id) : undefined,
        sku: dto.sku?.trim(),
        product_name: dto.product_name?.trim(),
        description:
          dto.description !== undefined
            ? dto.description?.trim() || null
            : undefined,
        price: dto.price !== undefined ? dto.price.toFixed(2) : undefined,
        status: dto.status,
      },
      include: {
        category: { select: { category_id: true, category_name: true } },
        images: { orderBy: [{ is_primary: 'desc' }, { sort_order: 'asc' }] },
      },
    });
  }

  async softDelete(productId: bigint) {
    const existing = await this.prisma.product.findUnique({
      where: { product_id: productId },
    });
    if (!existing) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.product.update({
      where: { product_id: productId },
      data: { status: ProductStatus.inactive },
    });
  }

  async addImage(productId: bigint, dto: CreateProductImageDto) {
    const product = await this.prisma.product.findUnique({
      where: { product_id: productId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const existingCount = await tx.productImage.count({
        where: { product_id: productId },
      });
      const isPrimary = dto.is_primary === true || existingCount === 0;

      if (isPrimary) {
        await tx.productImage.updateMany({
          where: { product_id: productId, is_primary: true },
          data: { is_primary: false },
        });
      }

      return tx.productImage.create({
        data: {
          product_id: productId,
          image_url: dto.image_url.trim(),
          is_primary: isPrimary,
          sort_order: dto.sort_order ?? existingCount,
        },
      });
    });
  }

  async removeImage(productId: bigint, imageId: bigint) {
    const image = await this.prisma.productImage.findFirst({
      where: { image_id: imageId, product_id: productId },
    });
    if (!image) {
      throw new NotFoundException('Product image not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.productImage.delete({ where: { image_id: imageId } });

      if (image.is_primary) {
        const nextImage = await tx.productImage.findFirst({
          where: { product_id: productId },
          orderBy: { sort_order: 'asc' },
        });
        if (nextImage) {
          await tx.productImage.update({
            where: { image_id: nextImage.image_id },
            data: { is_primary: true },
          });
        }
      }
    });

    return { message: 'Product image deleted successfully' };
  }
}
