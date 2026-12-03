import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'
import { Roles } from '../auth/authorization'
import { AdminCatalogService } from './admin-catalog.service'
import * as actions from './catalog-actions'
import type { RecipeItemRow } from './catalog-types'

@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly service: AdminCatalogService) {}

  @Roles('ADMIN')
  @Get('catalog-system')
  list() {
    return this.service.list()
  }

  @Roles('ADMIN')
  @Post('packages')
  postAdminPackage(@Body() b: actions.UpsertAdminPackagePayload) {
    return this.service.postAdminPackage(b)
  }

  @Roles('ADMIN')
  @Put('packages/:id')
  putAdminPackage(@Param('id') id: string, @Body() b: actions.UpsertAdminPackagePayload) {
    return this.service.putAdminPackage(id, b)
  }

  @Roles('ADMIN')
  @Post('add-ons')
  postAdminAddOn(@Body() b: actions.UpsertAdminAddOnPayload) {
    return this.service.postAdminAddOn(b)
  }

  @Roles('ADMIN')
  @Put('add-ons/:id')
  putAdminAddOn(@Param('id') id: string, @Body() b: actions.UpsertAdminAddOnPayload) {
    return this.service.putAdminAddOn(id, b)
  }

  @Roles('ADMIN')
  @Post('dishes')
  postAdminDish(@Body() b: actions.UpsertAdminDishPayload) {
    return this.service.postAdminDish(b)
  }

  @Roles('ADMIN')
  @Put('dishes/:id')
  putAdminDish(@Param('id') id: string, @Body() b: actions.UpsertAdminDishPayload) {
    return this.service.putAdminDish(id, b)
  }

  @Roles('ADMIN')
  @Post('weekly-menus')
  postWeeklyMenu(@Body() b: actions.UpsertWeeklyMenuPayload) {
    return this.service.postWeeklyMenu(b)
  }

  @Roles('ADMIN')
  @Put('weekly-menus/:id')
  putWeeklyMenu(@Param('id') id: string, @Body() b: actions.UpsertWeeklyMenuPayload) {
    return this.service.putWeeklyMenu(id, b)
  }

  @Roles('ADMIN')
  @Put('dishes/:id/recipe')
  @HttpCode(204)
  recipe(@Param('id') id: string, @Body('recipe_items') lines: RecipeItemRow[]) {
    return this.service.recipe(id, lines)
  }

  @Roles('ADMIN')
  @Post('weekly-menus/:id/publish')
  @HttpCode(204)
  publish(@Param('id') id: string) {
    return this.service.publish(id)
  }

  @Roles('ADMIN')
  @Patch('delivery-zones/:id/toggle')
  @HttpCode(204)
  zone(@Param('id') id: string) {
    return this.service.zone(id)
  }

  @Roles('ADMIN')
  @Patch('system-settings/:id')
  setting(@Param('id') id: string, @Body('setting_value') value: string) {
    return this.service.setting(id, value)
  }
}
