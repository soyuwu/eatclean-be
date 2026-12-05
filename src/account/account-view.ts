import type { Review } from '../orders/detail'
import type { CheckoutOrderRecord } from '../orders/types'
import type { ConsultationTicket, SupportCaseDetail } from '../support/types'
import type { CustomerAllergy, TdeeCalculationResult } from '../survey/types'
import type { AccountOverview } from './types'

// Transaction-scoped projection assembled for the selected workflow.
export interface AccountView extends AccountOverview {
  dishCalories?: Record<string, number>
  consultations?: ConsultationTicket[]
  cases?: SupportCaseDetail[]
  orders?: CheckoutOrderRecord[]
  reviews?: Review[]
  allergies: CustomerAllergy[]
  survey: TdeeCalculationResult | null
}

export type AccountScope = 'identity' | 'profile' | 'survey' | 'orders' | 'consultations' | 'care'
