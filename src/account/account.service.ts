import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common'
import { digest } from '../auth/credentials'
import type { EntityManager } from 'typeorm'
import type { AccountView, AccountScope } from './account-view'
import { AccountRepository } from './account.repository'

@Injectable()
export class AccountService {
  constructor(private readonly repository: AccountRepository) {}

  async readOptional<T, G>(
    scope: AccountScope,
    header: string | undefined,
    read: (state: AccountView) => T,
    guest: G,
  ): Promise<T | G> {
    if (!header) return guest
    try {
      return await this.access(scope, header, read)
    } catch (error) {
      if (error instanceof UnauthorizedException) return guest
      throw error
    }
  }

  async access<T>(
    scope: AccountScope,
    header: string | undefined,
    action: (state: AccountView, manager: EntityManager) => T | Promise<T>,
    write = false,
    deliveryDates?: (state: AccountView) => string[],
  ): Promise<T> {
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException()
    return this.repository.withSession(
      scope,
      digest(header.slice(7)),
      write,
      !!deliveryDates,
      (state, locked, manager) => {
        if (state?.user.status !== 'ACTIVE') throw new UnauthorizedException()
        if (locked && deliveryDates && deliveryDates(state).some((date) => Object.hasOwn(locked, date)))
          throw new ConflictException('Ngày giao đã chốt kế hoạch. Vui lòng chọn lịch khác.')
        return action(state, manager)
      },
    )
  }
}
