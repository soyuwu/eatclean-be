import { BadRequestException, Injectable } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { AccountService } from '../account/account.service'
import { profileFields } from '../account/profile-fields'
import { CatalogService } from '../catalog/catalog.service'
import { validateRequest } from '../validation/request-validation'
import { computeTdeeResult } from './calculator'
import { SurveyPreferencesDto } from './survey.dto'
import type { TdeeSurveyInput } from './types'

@Injectable()
export class SurveyService {
  constructor(
    private readonly accounts: AccountService,
    private readonly catalogService: CatalogService,
  ) {}

  async bootstrap(h: string) {
    const {allergens,packages}=await this.catalogService.getCatalog()
    const catalog={allergens,packages}
    return this.accounts.readOptional('survey',
      h,
      (s) => ({
        ...catalog,
        customer_profile: s.customer_profile,
        customer_allergies: s.allergies,
        last_result: s.survey,
      }),
      { ...catalog, customer_profile: null, customer_allergies: [], last_result: null },
    )
  }

  async calculate(h: string, input: TdeeSurveyInput) {
    const {packages,allergens}=await this.catalogService.getCatalog()
    const fields = profileFields(input)
    validateRequest(SurveyPreferencesDto, input)
    if (
      Object.values(fields).includes(null) ||
      !input.allergen_ids.every((id) => allergens.some((a) => a.id === id))
    )
      throw new BadRequestException()
    if (!h) return computeTdeeResult(input, packages, null, [])
    return this.accounts.access('survey',
      h,
      (s) => {
        const profile = Object.assign(s.customer_profile!, fields)
        s.allergies = [...new Set(input.allergen_ids)].map((allergen_id) => ({
          id: randomUUID(),
          customer_profile_id: profile.id,
          allergen_id,
        }))
        return (s.survey = computeTdeeResult(input, packages, profile, s.allergies))
      },
      true,
    )
  }

  reset(h: string) {
    if (h)
      return this.accounts.access('survey',
        h,
        (s) => {
          s.survey = null
        },
        true,
      )
  }
}
