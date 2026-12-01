import {
  Body,
  Controller,
  Delete,
  Get,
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
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ParseBigIntPipe } from '../common/pipes/parse-bigint.pipe';
import { CreateProductImageDto } from './dto/create-product-image.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Browse, search, and filter products by category (paginated)',
  })
  findAll(@Query() query: QueryProductsDto) {
    return this.productsService.findAll(query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'View product details with images' })
  findOne(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.productsService.findOne(id);
  }

  @Post()
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a product (Admin)' })
  create(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.create(admin.user_id, dto);
  }

  @Patch(':id')
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Edit a product (Admin)' })
  update(
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Soft-delete a product by setting status to inactive (Admin)',
  })
  remove(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.productsService.softDelete(id);
  }

  @Post(':id/images')
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add an image record to a product (Admin)' })
  addImage(
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() dto: CreateProductImageDto,
  ) {
    return this.productsService.addImage(id, dto);
  }

  @Delete(':id/images/:imageId')
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove a product image (Admin)' })
  removeImage(
    @Param('id', ParseBigIntPipe) id: bigint,
    @Param('imageId', ParseBigIntPipe) imageId: bigint,
  ) {
    return this.productsService.removeImage(id, imageId);
  }
}
