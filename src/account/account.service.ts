import { ConflictException,Injectable,OnModuleInit,UnauthorizedException } from '@nestjs/common'
import { DatabaseService } from '../database.service'
import type { Review } from '../orders/detail'
import type { CheckoutOrderRecord } from '../orders/types'
import type { ConsultationTicket,SupportCaseDetail } from '../support/types'
import type { CustomerAllergy,TdeeCalculationResult } from '../survey/types'
import type { AccountOverview } from './types'

import { digest } from '../auth/credentials'

export interface AccountState extends AccountOverview {
  consultations?: ConsultationTicket[]
  cases?: SupportCaseDetail[]
  orders?: CheckoutOrderRecord[]
  reviews?: Review[]
  allergies: CustomerAllergy[]
  survey: TdeeCalculationResult | null
}

@Injectable()
export class AccountService implements OnModuleInit {
  constructor(private readonly db: DatabaseService) {}

  async onModuleInit() {
    await this.db.pool.query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id uuid PRIMARY KEY, email text UNIQUE NOT NULL, password_hash text NOT NULL, state jsonb NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash text PRIMARY KEY, account_id uuid REFERENCES accounts(id) ON DELETE CASCADE,
        expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
      );
      CREATE TABLE IF NOT EXISTS password_resets(account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, token_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, issued_at timestamptz NOT NULL DEFAULT now());
    `)
  }

  async readOptional<T, G>(header: string | undefined, read: (state: AccountState) => T, guest: G): Promise<T | G> {
    if (!header) return guest
    try {
      return await this.access(header, read)
    } catch (error) {
      if (error instanceof UnauthorizedException) return guest
      throw error
    }
  }

  async access<T>(header: string | undefined, action: (state: AccountState) => T, write = false, deliveryDates?: (state: AccountState) => string[]): Promise<T> {
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException()
    const client = await this.db.pool.connect()
    try {
      await client.query('BEGIN')
      const locked = deliveryDates
        ? (await client.query("SELECT data->'plans' AS plans FROM operations WHERE id=1 FOR SHARE")).rows[0].plans
        : undefined
      const {rows} = await client.query(`SELECT a.state FROM accounts a JOIN sessions s ON s.account_id=a.id
        WHERE s.token_hash=$1 AND s.expires_at>now() ${write ? 'FOR UPDATE OF a' : ''}`, [digest(header.slice(7))])
      const state = rows[0]?.state as AccountState | undefined
      if (state?.user.status !== 'ACTIVE') throw new UnauthorizedException()
      if (deliveryDates && deliveryDates(state).some(date => Object.hasOwn(locked, date)))
        throw new ConflictException('Ngày giao đã chốt kế hoạch. Vui lòng chọn lịch khác.')
      const result = action(state)
      if (write) await client.query('UPDATE accounts SET state=$1 WHERE id=$2', [state,state.user.id])
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally { client.release() }
  }

}
