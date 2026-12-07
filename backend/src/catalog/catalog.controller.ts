import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CatalogQueryDto } from './dto/catalog-query.dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { catalogQuerySchema } from '../common/validation/schemas';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('products')
  async publicProducts(@Query(new ZodValidationPipe(catalogQuerySchema)) query: CatalogQueryDto) {
    return this.catalogService.publicProducts(query);
  }

  @Get('products/:id')
  async publicProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.publicProduct(id);
  }
}
