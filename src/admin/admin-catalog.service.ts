import { BadRequestException,Injectable } from '@nestjs/common'
import type { AccountState } from '../account/account.service'
import { OperationsService } from '../operations/operations.service'
import * as actions from './catalog-actions'
import type { AdminCatalogSystemData,RecipeItemRow } from './catalog-types'
import { managedCatalog } from './managed-catalog'



@Injectable()
export class AdminCatalogService {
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

  async list(h:string) {
    await this.ops.authorize(h,['ADMIN'])
    const catalog=managedCatalog(await this.ops.read())
    const {rows}=await this.ops.db.pool.query<Pick<AccountState,'user'|'role'>>("SELECT state->'user' AS \"user\",state->'role' AS role FROM accounts ORDER BY email")
    return {...catalog,users:rows.map(({user,role})=>({...user,role_code:role.code,role_name:role.name}))}
  }

  async postAdminPackage(h:string, b:actions.UpsertAdminPackagePayload) {
    return this.edit(h,c=>actions.upsertAdminPackage(c,{...b,id:undefined}))
  }

  async putAdminPackage(h:string, id:string, b:actions.UpsertAdminPackagePayload) {
    return this.edit(h,c=>actions.upsertAdminPackage(c,{...b,id:id}))
  }

  async postAdminAddOn(h:string, b:actions.UpsertAdminAddOnPayload) {
    return this.edit(h,c=>actions.upsertAdminAddOn(c,{...b,id:undefined}))
  }

  async putAdminAddOn(h:string, id:string, b:actions.UpsertAdminAddOnPayload) {
    return this.edit(h,c=>actions.upsertAdminAddOn(c,{...b,id:id}))
  }

  async postAdminDish(h:string, b:actions.UpsertAdminDishPayload) {
    return this.edit(h,c=>actions.upsertAdminDish(c,{...b,id:undefined}))
  }

  async putAdminDish(h:string, id:string, b:actions.UpsertAdminDishPayload) {
    return this.edit(h,c=>actions.upsertAdminDish(c,{...b,id:id}))
  }

  async postWeeklyMenu(h:string, b:actions.UpsertWeeklyMenuPayload) {
    return this.edit(h,c=>actions.upsertWeeklyMenu(c,{...b,id:undefined}))
  }

  async putWeeklyMenu(h:string, id:string, b:actions.UpsertWeeklyMenuPayload) {
    return this.edit(h,c=>actions.upsertWeeklyMenu(c,{...b,id:id}))
  }

  recipe(h:string, id:string, lines:RecipeItemRow[]) {
    return this.edit(h,c=>actions.saveDishRecipe(c,id,lines))
  }

  publish(h:string, id:string) {return this.edit(h,c=>actions.publishWeeklyMenu(c,id))}

  zone(h:string, id:string) {return this.edit(h,c=>actions.toggleZoneActive(c,id))}

  setting(h:string, id:string, value:string) {
    return this.edit(h,c=>{
      if(typeof value!=='string'||(id==='cutoff'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))||
        (id==='waste'&&(!Number.isFinite(Number(value))||+value<0||+value>=100)))throw new BadRequestException()
      return actions.updateSystemSetting(c,id,value)
    })
  }
}
