import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common'
import { digest } from '../auth/credentials'
import type { AccountState } from './account-state'
import { AccountRepository } from './account.repository'

@Injectable()
export class AccountService {
  constructor(private readonly repository: AccountRepository) {}

  async readOptional<T, G>(
    header: string | undefined,
    read: (state: AccountState) => T,
    guest: G,
  ): Promise<T | G> {
    if (!header) return guest
    try {
      return await this.access(header, read)
    } catch (error) {
      if (error instanceof UnauthorizedException) return guest
      throw error
    }
  }

  async access<T>(
    header: string | undefined,
    action: (state: AccountState) => T,
    write = false,
    deliveryDates?: (state: AccountState) => string[],
  ): Promise<T> {
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException()
    return this.repository.withSession(digest(header.slice(7)), write, !!deliveryDates, (state, locked) => {
      if (state?.user.status !== 'ACTIVE') throw new UnauthorizedException()
      if (locked && deliveryDates && deliveryDates(state).some((date) => Object.hasOwn(locked, date)))
        throw new ConflictException('Ngày giao đã chốt kế hoạch. Vui lòng chọn lịch khác.')
      return action(state)
    })
  }
}
