import { Controller, Get, Query } from '@nestjs/common'
import { CatalogService } from './catalog.service'

@Controller()
export class CatalogController {
  constructor(private readonly service: CatalogService) {}

  @Get('catalog')
  catalog() {
    return this.service.getCatalog()
  }

  @Get('packages')
  packages(@Query('featured') featured?: string) {
    return this.service.getPackages(featured === 'true')
  }

  @Get('delivery-zones')
  zones() {
    return this.service.getZones()
  }

  @Get('add-on-products')
  addOns() {
    return this.service.getAddOns()
  }

  @Get('shipping/quote')
  quote(@Query('delivery_zone_id') zoneId: string) {
    return this.service.quote(zoneId)
  }
}
