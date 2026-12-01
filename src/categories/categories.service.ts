import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CategoryStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllActive(includeInactive = false) {
    return this.prisma.category.findMany({
      where: includeInactive ? {} : { status: CategoryStatus.active },
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { category_name: 'asc' },
    });
  }

  async findOne(categoryId: bigint) {
    const category = await this.prisma.category.findUnique({
      where: { category_id: categoryId },
      include: {
        _count: { select: { products: true } },
      },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  async create(dto: CreateCategoryDto) {
    const name = dto.category_name.trim();
    const existing = await this.prisma.category.findUnique({
      where: { category_name: name },
    });
    if (existing) {
      throw new ConflictException('A category with this name already exists');
    }

    return this.prisma.category.create({
      data: {
        category_name: name,
        description: dto.description?.trim() ?? null,
        status: dto.status ?? CategoryStatus.active,
      },
    });
  }

  async update(categoryId: bigint, dto: UpdateCategoryDto) {
    const existing = await this.prisma.category.findUnique({
      where: { category_id: categoryId },
    });
    if (!existing) {
      throw new NotFoundException('Category not found');
    }

    if (dto.category_name !== undefined) {
      const name = dto.category_name.trim();
      const duplicate = await this.prisma.category.findFirst({
        where: {
          category_name: name,
          NOT: { category_id: categoryId },
        },
      });
      if (duplicate) {
        throw new ConflictException('A category with this name already exists');
      }
    }

    return this.prisma.category.update({
      where: { category_id: categoryId },
      data: {
        category_name: dto.category_name?.trim(),
        description:
          dto.description !== undefined
            ? dto.description?.trim() || null
            : undefined,
        status: dto.status,
      },
    });
  }

  async remove(categoryId: bigint) {
    const existing = await this.prisma.category.findUnique({
      where: { category_id: categoryId },
      include: { _count: { select: { products: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Category not found');
    }

    if (existing._count.products > 0) {
      throw new ConflictException(
        'Cannot delete category because it still has associated products',
      );
    }

    await this.prisma.category.delete({
      where: { category_id: categoryId },
    });

    return { message: 'Category deleted successfully' };
  }
}
