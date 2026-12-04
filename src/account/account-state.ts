import type { Review } from '../orders/detail'
import type { CheckoutOrderRecord } from '../orders/types'
import type { ConsultationTicket,SupportCaseDetail } from '../support/types'
import type { CustomerAllergy,TdeeCalculationResult } from '../survey/types'
import type { AccountOverview } from './types'


export interface AccountState extends AccountOverview {
  consultations?: ConsultationTicket[]
  cases?: SupportCaseDetail[]
  orders?: CheckoutOrderRecord[]
  reviews?: Review[]
  allergies: CustomerAllergy[]
  survey: TdeeCalculationResult | null
}
