import { ADD_ON_PRODUCTS } from '../catalog/add-ons'
import { buildCatalog,CATALOG_DISHES } from '../catalog/seed'
import type { Operations } from '../operations/operations.repository'
import type { AdminCatalogSystemData } from './catalog-types'

export function managedCatalog(state: Operations): AdminCatalogSystemData {
  if (state.catalog) return state.catalog
  const base=buildCatalog()
  return {
    packages:base.packages,delivery_zones:base.delivery_zones,add_on_products:ADD_ON_PRODUCTS,
    dishes:CATALOG_DISHES.map(d=>({...d,allergen_names:d.allergens.map(a=>a.name),recipe_items:state.recipes[d.id]??[]})),
    users:[],system_settings:[
      {id:'cutoff',setting_key:'CUTOFF_TIME',setting_value:'23:59',description:'Giờ chốt kế hoạch ngày giao'},
      {id:'waste',setting_key:'BOM_WASTE_PCT',setting_value:'0',description:'Tỷ lệ hao hụt khi tính nguyên liệu (%)'},
    ],
    weekly_menus:base.weekly_menus.map(m=>({...m,menu_items:m.days.flatMap(d=>d.items.map(i=>({id:i.id,menu_date:d.menu_date,
      weekday_label:d.weekday_label,meal_slot:i.meal_slot,dish_id:i.dish.id})))})),
  }
}
