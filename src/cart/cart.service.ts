import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  private async getOrCreateCart(userId: bigint) {
    let cart = await this.prisma.cart.findUnique({
      where: { user_id: userId },
    });
    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { user_id: userId },
      });
    }
    return cart;
  }

  async getCart(userId: bigint) {
    const cart = await this.getOrCreateCart(userId);
    const fullCart = await this.prisma.cart.findUniqueOrThrow({
      where: { cart_id: cart.cart_id },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: {
                  where: { is_primary: true },
                  take: 1,
                },
              },
            },
          },
          orderBy: { created_at: 'asc' },
        },
      },
    });

    let subtotal = 0;
    let totalItems = 0;

    const items = fullCart.items.map((item) => {
      const unitPrice = Number(item.product.price.toString());
      const lineSubtotal = Number((unitPrice * item.quantity).toFixed(2));
      subtotal += lineSubtotal;
      totalItems += item.quantity;

      return {
        cart_item_id: item.cart_item_id,
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: unitPrice,
        line_subtotal: lineSubtotal,
        product: {
          product_id: item.product.product_id,
          sku: item.product.sku,
          product_name: item.product.product_name,
          price: unitPrice,
          stock_quantity: item.product.stock_quantity,
          status: item.product.status,
          primary_image: item.product.images[0]?.image_url ?? null,
        },
      };
    });

    return {
      cart_id: fullCart.cart_id,
      user_id: fullCart.user_id,
      total_items: totalItems,
      subtotal: Number(subtotal.toFixed(2)),
      items,
      updated_at: fullCart.updated_at,
    };
  }

  async addItem(userId: bigint, dto: AddCartItemDto) {
    const productId = BigInt(dto.product_id);
    const addQty = dto.quantity ?? 1;

    const product = await this.prisma.product.findUnique({
      where: { product_id: productId },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    if (product.status !== ProductStatus.active) {
      throw new BadRequestException('Product is not available for purchase');
    }

    const cart = await this.getOrCreateCart(userId);
    const existingItem = await this.prisma.cartItem.findUnique({
      where: {
        cart_id_product_id: {
          cart_id: cart.cart_id,
          product_id: productId,
        },
      },
    });

    const newQuantity = (existingItem?.quantity ?? 0) + addQty;
    if (newQuantity > product.stock_quantity) {
      throw new BadRequestException(
        `Insufficient stock. Available: ${product.stock_quantity}`,
      );
    }

    if (existingItem) {
      await this.prisma.cartItem.update({
        where: { cart_item_id: existingItem.cart_item_id },
        data: { quantity: newQuantity },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cart_id: cart.cart_id,
          product_id: productId,
          quantity: newQuantity,
        },
      });
    }

    return this.getCart(userId);
  }

  async updateItem(userId: bigint, cartItemId: bigint, dto: UpdateCartItemDto) {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.prisma.cartItem.findFirst({
      where: { cart_item_id: cartItemId, cart_id: cart.cart_id },
      include: { product: true },
    });

    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    if (item.product.status !== ProductStatus.active) {
      throw new BadRequestException('Product is no longer active');
    }

    if (dto.quantity > item.product.stock_quantity) {
      throw new BadRequestException(
        `Insufficient stock. Available: ${item.product.stock_quantity}`,
      );
    }

    await this.prisma.cartItem.update({
      where: { cart_item_id: cartItemId },
      data: { quantity: dto.quantity },
    });

    return this.getCart(userId);
  }

  async removeItem(userId: bigint, cartItemId: bigint) {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.prisma.cartItem.findFirst({
      where: { cart_item_id: cartItemId, cart_id: cart.cart_id },
    });

    if (!item) {
      throw new NotFoundException('Cart item not found');
    }

    await this.prisma.cartItem.delete({
      where: { cart_item_id: cartItemId },
    });

    return this.getCart(userId);
  }

  async clearCart(userId: bigint) {
    const cart = await this.getOrCreateCart(userId);
    await this.prisma.cartItem.deleteMany({
      where: { cart_id: cart.cart_id },
    });
    return this.getCart(userId);
  }
}
