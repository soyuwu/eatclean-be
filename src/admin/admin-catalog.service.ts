import { BadRequestException, Injectable } from '@nestjs/common'
import { AccountRepository } from '../account/account.repository'
import { OperationsRepository } from '../operations/operations.repository'
import * as actions from './catalog-actions'
import type { AdminCatalogSystemData, RecipeItemRow } from './catalog-types'
import { managedCatalog } from './managed-catalog'

@Injectable()
export class AdminCatalogService {
  constructor(
    private readonly ops: OperationsRepository,
    private readonly accountRepository: AccountRepository,
  ) {}

  private async edit<T>(apply: (catalog: AdminCatalogSystemData) => T) {
    return this.ops.update((s) => {
      const catalog = managedCatalog(s)
      const result = apply(catalog)
      s.catalog = catalog
      s.recipes = Object.fromEntries(catalog.dishes.map((d) => [d.id, d.recipe_items]))
      return result
    })
  }

  async list() {
    const catalog = managedCatalog(await this.ops.read())
    const rows = await this.accountRepository.identities()
    return {
      ...catalog,
      users: rows.map(({ user, role }) => ({ ...user, role_code: role.code, role_name: role.name })),
    }
  }

  async postAdminPackage(b: actions.UpsertAdminPackagePayload) {
    return this.edit((c) => actions.upsertAdminPackage(c, { ...b, id: undefined }))
  }

  async putAdminPackage(id: string, b: actions.UpsertAdminPackagePayload) {
    return this.edit((c) => actions.upsertAdminPackage(c, { ...b, id: id }))
  }

  async postAdminAddOn(b: actions.UpsertAdminAddOnPayload) {
    return this.edit((c) => actions.upsertAdminAddOn(c, { ...b, id: undefined }))
  }

  async putAdminAddOn(id: string, b: actions.UpsertAdminAddOnPayload) {
    return this.edit((c) => actions.upsertAdminAddOn(c, { ...b, id: id }))
  }

  async postAdminDish(b: actions.UpsertAdminDishPayload) {
    return this.edit((c) => actions.upsertAdminDish(c, { ...b, id: undefined }))
  }

  async putAdminDish(id: string, b: actions.UpsertAdminDishPayload) {
    return this.edit((c) => actions.upsertAdminDish(c, { ...b, id: id }))
  }

  async postWeeklyMenu(b: actions.UpsertWeeklyMenuPayload) {
    return this.edit((c) => actions.upsertWeeklyMenu(c, { ...b, id: undefined }))
  }

  async putWeeklyMenu(id: string, b: actions.UpsertWeeklyMenuPayload) {
    return this.edit((c) => actions.upsertWeeklyMenu(c, { ...b, id: id }))
  }

  recipe(id: string, lines: RecipeItemRow[]) {
    return this.edit((c) => actions.saveDishRecipe(c, id, lines))
  }

  publish(id: string) {
    return this.edit((c) => actions.publishWeeklyMenu(c, id))
  }

  zone(id: string) {
    return this.edit((c) => actions.toggleZoneActive(c, id))
  }

  setting(id: string, value: string) {
    return this.edit((c) => {
      if (
        typeof value !== 'string' ||
        (id === 'cutoff' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) ||
        (id === 'waste' && (!Number.isFinite(Number(value)) || +value < 0 || +value >= 100))
      )
        throw new BadRequestException()
      return actions.updateSystemSetting(c, id, value)
    })
  }
}
