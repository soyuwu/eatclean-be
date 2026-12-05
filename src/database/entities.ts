import * as auth from './auth.entities'
import * as account from './account.entities'
import * as catalog from './catalog.entities'
import * as inventory from './inventory.entities'
import * as orders from './orders.entities'
import * as dashboard from './dashboard.entities'
import * as fulfillment from './fulfillment.entities'
import * as support from './support.entities'
import * as admin from './admin.entities'
import * as survey from './survey.entities'

export const entities = [
  ...Object.values(auth),
  ...Object.values(account),
  ...Object.values(catalog),
  ...Object.values(inventory),
  ...Object.values(orders),
  ...Object.values(dashboard),
  ...Object.values(fulfillment),
  ...Object.values(support),
  ...Object.values(admin),
  ...Object.values(survey),
]
