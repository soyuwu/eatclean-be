import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Post } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { AccountService } from '../account/account.service'
import { profileFields } from '../account/profile-fields'
import { CatalogService } from '../catalog/catalog.service'
import { CATALOG_ALLERGENS } from '../catalog/seed'
import { computeTdeeResult } from './calculator'
import type { TdeeSurveyInput } from './types'

@Controller()
export class SurveyController {
  constructor(private readonly accounts: AccountService, private readonly catalogService: CatalogService) {}

  @Get('tdee/bootstrap')
  async bootstrap(@Headers('authorization') h: string) {
    const catalog = {allergens:CATALOG_ALLERGENS,packages:await this.catalogService.getPackages(false)}
    return this.accounts.readOptional(h,
      s => ({...catalog,customer_profile:s.customer_profile,customer_allergies:s.allergies,last_result:s.survey}),
      {...catalog,customer_profile:null,customer_allergies:[],last_result:null})
  }

  @Post('tdee/calculate')
  async calculate(@Headers('authorization') h: string,@Body() input: TdeeSurveyInput) {
    const packages = await this.catalogService.getPackages(false)
    const fields = profileFields(input)
    if (Object.values(fields).includes(null) || !['BALANCED','HIGH_PROTEIN','LOW_CARB','VEGETARIAN'].includes(input.taste_preference)
      || !Array.isArray(input.allergen_ids) || !input.allergen_ids.every(id => CATALOG_ALLERGENS.some(a => a.id === id))) throw new BadRequestException()
    if (!h) return computeTdeeResult(input,packages,null,[])
    return this.accounts.access(h,s => {
      const profile = Object.assign(s.customer_profile!,fields)
      s.allergies = [...new Set(input.allergen_ids)].map(allergen_id => ({id:randomUUID(),customer_profile_id:profile.id,allergen_id}))
      return s.survey = computeTdeeResult(input,packages,profile,s.allergies)
    },true)
  }

  @Post('tdee/reset') @HttpCode(204)
  reset(@Headers('authorization') h: string) {
    if (h) return this.accounts.access(h,s => {s.survey = null},true)
  }
}
