import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';

@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForUser(userId: bigint) {
    return this.prisma.address.findMany({
      where: { user_id: userId },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
    });
  }

  async create(userId: bigint, dto: CreateAddressDto) {
    return this.prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({
        where: { user_id: userId },
      });
      const shouldBeDefault = dto.is_default === true || existingCount === 0;

      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { user_id: userId, is_default: true },
          data: { is_default: false },
        });
      }

      return tx.address.create({
        data: {
          user_id: userId,
          address_label: dto.address_label?.trim() ?? null,
          recipient_name: dto.recipient_name.trim(),
          phone_number: dto.phone_number.trim(),
          address_line: dto.address_line.trim(),
          barangay: dto.barangay?.trim() ?? null,
          city: dto.city.trim(),
          province: dto.province.trim(),
          postal_code: dto.postal_code?.trim() ?? null,
          is_default: shouldBeDefault,
        },
      });
    });
  }

  async update(userId: bigint, addressId: bigint, dto: UpdateAddressDto) {
    const existing = await this.prisma.address.findFirst({
      where: { address_id: addressId, user_id: userId },
    });
    if (!existing) {
      throw new NotFoundException('Address not found');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.is_default === true) {
        await tx.address.updateMany({
          where: {
            user_id: userId,
            is_default: true,
            NOT: { address_id: addressId },
          },
          data: { is_default: false },
        });
      }

      return tx.address.update({
        where: { address_id: addressId },
        data: {
          address_label:
            dto.address_label !== undefined
              ? dto.address_label?.trim() || null
              : undefined,
          recipient_name: dto.recipient_name?.trim(),
          phone_number: dto.phone_number?.trim(),
          address_line: dto.address_line?.trim(),
          barangay:
            dto.barangay !== undefined
              ? dto.barangay?.trim() || null
              : undefined,
          city: dto.city?.trim(),
          province: dto.province?.trim(),
          postal_code:
            dto.postal_code !== undefined
              ? dto.postal_code?.trim() || null
              : undefined,
          is_default: dto.is_default,
        },
      });
    });
  }

  async remove(userId: bigint, addressId: bigint) {
    const existing = await this.prisma.address.findFirst({
      where: { address_id: addressId, user_id: userId },
    });
    if (!existing) {
      throw new NotFoundException('Address not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { address_id: addressId } });

      if (existing.is_default) {
        const nextAddress = await tx.address.findFirst({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
        });
        if (nextAddress) {
          await tx.address.update({
            where: { address_id: nextAddress.address_id },
            data: { is_default: true },
          });
        }
      }
    });

    return { message: 'Address deleted successfully' };
  }
}
