import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { UpdatePaymentStatusDto } from './dto/update-payment-status.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('orders/:id/payment')
  @Roles('customer')
  @ApiOperation({
    summary: 'Record a payment (method and reference) for an order (Customer)',
  })
  recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseBigIntPipe) orderId: bigint,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.paymentsService.recordPayment(user.user_id, orderId, dto);
  }

  @Get('orders/:id/payment')
  @Roles('customer', 'admin')
  @ApiOperation({ summary: 'View the payment of an order' })
  getOrderPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseBigIntPipe) orderId: bigint,
  ) {
    return this.paymentsService.getOrderPayment(user, orderId);
  }

  @Patch('payments/:id/status')
  @Roles('admin')
  @ApiOperation({
    summary: 'Mark a payment paid, failed, or refunded (Admin)',
  })
  updatePaymentStatus(
    @Param('id', ParseBigIntPipe) paymentId: bigint,
    @Body() dto: UpdatePaymentStatusDto,
  ) {
    return this.paymentsService.updatePaymentStatus(paymentId, dto);
  }
}
