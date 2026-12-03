import { Body,Controller,Get,Headers,HttpCode,Param,Patch,Post,Put } from '@nestjs/common'
import { AdminCatalogService } from './admin-catalog.service'
import * as actions from './catalog-actions'
import type { RecipeItemRow } from './catalog-types'

@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly service: AdminCatalogService) {}

  @Get('catalog-system')
  list(@Headers('authorization') h:string) {
    return this.service.list(h)
  }

  @Post('packages')
  postAdminPackage(@Headers('authorization') h:string, @Body() b:actions.UpsertAdminPackagePayload) {
    return this.service.postAdminPackage(h, b)
  }

  @Put('packages/:id')
  putAdminPackage(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:actions.UpsertAdminPackagePayload) {
    return this.service.putAdminPackage(h, id, b)
  }

  @Post('add-ons')
  postAdminAddOn(@Headers('authorization') h:string, @Body() b:actions.UpsertAdminAddOnPayload) {
    return this.service.postAdminAddOn(h, b)
  }

  @Put('add-ons/:id')
  putAdminAddOn(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:actions.UpsertAdminAddOnPayload) {
    return this.service.putAdminAddOn(h, id, b)
  }

  @Post('dishes')
  postAdminDish(@Headers('authorization') h:string, @Body() b:actions.UpsertAdminDishPayload) {
    return this.service.postAdminDish(h, b)
  }

  @Put('dishes/:id')
  putAdminDish(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:actions.UpsertAdminDishPayload) {
    return this.service.putAdminDish(h, id, b)
  }

  @Post('weekly-menus')
  postWeeklyMenu(@Headers('authorization') h:string, @Body() b:actions.UpsertWeeklyMenuPayload) {
    return this.service.postWeeklyMenu(h, b)
  }

  @Put('weekly-menus/:id')
  putWeeklyMenu(@Headers('authorization') h:string, @Param('id') id:string, @Body() b:actions.UpsertWeeklyMenuPayload) {
    return this.service.putWeeklyMenu(h, id, b)
  }

  @Put('dishes/:id/recipe')
  @HttpCode(204)
  recipe(@Headers('authorization') h:string, @Param('id') id:string, @Body('recipe_items') lines:RecipeItemRow[]) {
    return this.service.recipe(h, id, lines)
  }

  @Post('weekly-menus/:id/publish')
  @HttpCode(204)
  publish(@Headers('authorization') h:string, @Param('id') id:string) {
    return this.service.publish(h, id)
  }

  @Patch('delivery-zones/:id/toggle')
  @HttpCode(204)
  zone(@Headers('authorization') h:string, @Param('id') id:string) {
    return this.service.zone(h, id)
  }

  @Patch('system-settings/:id')
  setting(@Headers('authorization') h:string, @Param('id') id:string, @Body('setting_value') value:string) {
    return this.service.setting(h, id, value)
  }
}
