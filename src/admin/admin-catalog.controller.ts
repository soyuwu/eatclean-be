import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'
import { OperationsService } from '../operations/operations.service'
import { managedCatalog } from './managed-catalog'
import type { AdminCatalogSystemData, RecipeItemRow } from './catalog-types'
import * as actions from './catalog-actions'
import type {AccountState} from '../account/account.service'

@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly ops: OperationsService) {}
  private async edit<T>(h:string, apply:(catalog:AdminCatalogSystemData)=>T){
    await this.ops.authorize(h,['ADMIN'])
    return this.ops.update(s=>{
      const catalog=managedCatalog(s)
      const result=apply(catalog)
      s.catalog=catalog
      s.recipes=Object.fromEntries(catalog.dishes.map(d=>[d.id,d.recipe_items]))
      return result
    })
  }

  @Get('catalog-system')
  async list(@Headers('authorization') h:string){
    await this.ops.authorize(h,['ADMIN'])
    const catalog=managedCatalog(await this.ops.read())
    const {rows}=await this.ops.db.pool.query<Pick<AccountState,'user'|'role'>>("SELECT state->'user' AS \"user\",state->'role' AS role FROM accounts ORDER BY email")
    return {...catalog,users:rows.map(({user,role})=>({...user,role_code:role.code,role_name:role.name}))}
  }

  @Post('packages')
  async postAdminPackage(@Headers('authorization') h:string,@Body() b:actions.UpsertAdminPackagePayload){
    return this.edit(h,c=>actions.upsertAdminPackage(c,{...b,id:undefined}))
  }

  @Put('packages/:id')
  async putAdminPackage(@Headers('authorization') h:string,@Param('id') id:string,@Body() b:actions.UpsertAdminPackagePayload){
    return this.edit(h,c=>actions.upsertAdminPackage(c,{...b,id:id}))
  }

  @Post('add-ons')
  async postAdminAddOn(@Headers('authorization') h:string,@Body() b:actions.UpsertAdminAddOnPayload){
    return this.edit(h,c=>actions.upsertAdminAddOn(c,{...b,id:undefined}))
  }

  @Put('add-ons/:id')
  async putAdminAddOn(@Headers('authorization') h:string,@Param('id') id:string,@Body() b:actions.UpsertAdminAddOnPayload){
    return this.edit(h,c=>actions.upsertAdminAddOn(c,{...b,id:id}))
  }

  @Post('dishes')
  async postAdminDish(@Headers('authorization') h:string,@Body() b:actions.UpsertAdminDishPayload){
    return this.edit(h,c=>actions.upsertAdminDish(c,{...b,id:undefined}))
  }

  @Put('dishes/:id')
  async putAdminDish(@Headers('authorization') h:string,@Param('id') id:string,@Body() b:actions.UpsertAdminDishPayload){
    return this.edit(h,c=>actions.upsertAdminDish(c,{...b,id:id}))
  }

  @Post('weekly-menus')
  async postWeeklyMenu(@Headers('authorization') h:string,@Body() b:actions.UpsertWeeklyMenuPayload){
    return this.edit(h,c=>actions.upsertWeeklyMenu(c,{...b,id:undefined}))
  }

  @Put('weekly-menus/:id')
  async putWeeklyMenu(@Headers('authorization') h:string,@Param('id') id:string,@Body() b:actions.UpsertWeeklyMenuPayload){
    return this.edit(h,c=>actions.upsertWeeklyMenu(c,{...b,id:id}))
  }

  @Put('dishes/:id/recipe') @HttpCode(204)
  recipe(@Headers('authorization') h:string,@Param('id') id:string,@Body('recipe_items') lines:RecipeItemRow[]){
    return this.edit(h,c=>actions.saveDishRecipe(c,id,lines))
  }
  @Post('weekly-menus/:id/publish') @HttpCode(204)
  publish(@Headers('authorization') h:string,@Param('id') id:string){return this.edit(h,c=>actions.publishWeeklyMenu(c,id))}
  @Patch('delivery-zones/:id/toggle') @HttpCode(204)
  zone(@Headers('authorization') h:string,@Param('id') id:string){return this.edit(h,c=>actions.toggleZoneActive(c,id))}
  @Patch('system-settings/:id')
  setting(@Headers('authorization') h:string,@Param('id') id:string,@Body('setting_value') value:string){
    return this.edit(h,c=>{
      if(typeof value!=='string'||(id==='cutoff'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))||
        (id==='waste'&&(!Number.isFinite(Number(value))||+value<0||+value>=100)))throw new BadRequestException()
      return actions.updateSystemSetting(c,id,value)
    })
  }
}
