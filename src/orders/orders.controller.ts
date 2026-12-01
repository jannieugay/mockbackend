import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CheckoutDto } from './dto/checkout.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @Roles('customer')
  @ApiOperation({
    summary:
      'Checkout: create an order from cart, snapshot customer/address, reduce stock (Customer)',
  })
  checkout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckoutDto,
  ) {
    return this.ordersService.checkout(user.user_id, dto);
  }

  @Get()
  @Roles('customer', 'admin')
  @ApiOperation({
    summary: 'List own orders (Customer) or all orders with filters (Admin)',
  })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryOrdersDto,
  ) {
    return this.ordersService.findAll(user, query);
  }

  @Get(':id')
  @Roles('customer', 'admin')
  @ApiOperation({
    summary: 'View one order with items and address (own order only for customer)',
  })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseBigIntPipe) id: bigint,
  ) {
    return this.ordersService.findOne(user, id);
  }

  @Get(':id/history')
  @Roles('customer', 'admin')
  @ApiOperation({
    summary: 'View order status history for tracking',
  })
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseBigIntPipe) id: bigint,
  ) {
    return this.ordersService.getHistory(user, id);
  }

  @Patch(':id/status')
  @Roles('admin')
  @ApiOperation({
    summary: 'Update the order status and log the change (Admin)',
  })
  updateStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(admin.user_id, id, dto);
  }

  @Post(':id/cancel')
  @Roles('customer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel own order while it is still pending (Customer)',
  })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() dto?: CancelOrderDto,
  ) {
    return this.ordersService.cancelOwnOrder(user.user_id, id, dto);
  }
}
