import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto';
import { QueryInventoryMovementsDto } from './dto/query-inventory-movements.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory')
@ApiBearerAuth()
@Roles('admin')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('movements')
  @ApiOperation({ summary: 'List stock movements with filters (Admin)' })
  findAll(@Query() query: QueryInventoryMovementsDto) {
    return this.inventoryService.findAllMovements(query);
  }

  @Post('movements')
  @ApiOperation({
    summary:
      'Record a stock-in or adjustment and update product stock (Admin)',
  })
  create(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateInventoryMovementDto,
  ) {
    return this.inventoryService.recordMovement(admin.user_id, dto);
  }
}
