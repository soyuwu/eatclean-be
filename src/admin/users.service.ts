import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { AccountView } from '../account/account-view'
import { AccountRepository } from '../account/account.repository'
import type { RoleCode } from '../account/types'
import type { Principal } from '../auth/authorization'
import { SessionRepository } from '../auth/session.repository'
import { DatabaseService } from '../database.service'
import type { AdminUserItem } from './catalog-types'

import { hashPassword } from '../auth/credentials'

const roles: Record<RoleCode, string> = {
  CUSTOMER: 'Khách hàng',
  ADMIN: 'Quản trị viên',
  CSKH: 'CSKH',
  WAREHOUSE: 'Kho',
  KITCHEN: 'Bếp',
  PACKER: 'Đóng gói',
}

function userRow(s: AccountView) {
  return { ...s.user, role_code: s.role.code, role_name: s.role.name }
}

export type UserInput = Pick<AdminUserItem, 'email' | 'full_name' | 'phone' | 'status' | 'role_code'> & {
  password?: string
}
export type CreateUserInput = UserInput & { password: string }

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly accountRepository: AccountRepository,
    private readonly sessions: SessionRepository,
  ) {}

  private async save(principal: Principal, id: string | undefined, b: Partial<UserInput>, partial: boolean) {
    const actor = principal.id
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new BadRequestException('Invalid user')
    if (partial && b.password !== undefined)
      throw new BadRequestException('Use PUT /admin/users/:id to change a password')
    if (!id || b.password !== undefined) {
      if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 256)
        throw new BadRequestException('Password must contain 8 to 256 characters')
    }
    if (
      !partial &&
      (typeof b.email !== 'string' ||
        !/^\S+@\S+\.\S+$/.test(b.email.trim()) ||
        typeof b.full_name !== 'string' ||
        !b.full_name.trim() ||
        !b.role_code ||
        !b.status)
    )
      throw new BadRequestException()
    if (
      (b.role_code !== undefined && !Object.hasOwn(roles, b.role_code)) ||
      (b.status !== undefined && !['ACTIVE', 'LOCKED', 'DEACTIVATED'].includes(b.status))
    )
      throw new BadRequestException()
    if (id === actor && ((b.role_code && b.role_code !== 'ADMIN') || (b.status && b.status !== 'ACTIVE')))
      throw new ConflictException('Cannot disable your current admin account')
    const passwordHash = b.password === undefined ? undefined : await hashPassword(b.password)
    const accountId = id ?? randomUUID()
    try {
      return await this.db.transaction(async (client) => {
        let state: AccountView
        if (id) {
          const found = await this.accountRepository.lockById(client, id)
          if (!found) throw new NotFoundException()
          state = found
        } else {
          state = {
            user: {
              id: accountId,
              email: '',
              full_name: '',
              role_id: 'customer',
              phone: null,
              status: 'ACTIVE',
            },
            role: { id: 'customer', code: 'CUSTOMER', name: roles.CUSTOMER },
            customer_profile: {
              id: randomUUID(),
              user_id: accountId,
              birth_date: null,
              gender: null,
              weight_kg: null,
              height_cm: null,
              activity_level: null,
              goal: null,
            },
            addresses: [],
            allergies: [],
            survey: null,
          }
        }
        const original=structuredClone(state)
        if (b.role_code) {
          state.role = { id: b.role_code.toLowerCase(), code: b.role_code, name: roles[b.role_code] }
          state.user.role_id = state.role.id
        }
        if (b.status) state.user.status = b.status
        if (!partial) {
          state.user.email = b.email!.trim().toLowerCase()
          state.user.full_name = b.full_name!.trim()
          state.user.phone = b.phone ?? null
        }
        if (id) {
          await this.accountRepository.save(client, original, state)
          if (passwordHash) {
            await client.update('users', id, { password_hash: passwordHash })
            await client.delete('password_resets', { account_id: id })
          }
        } else await this.accountRepository.create(client, state, passwordHash!)
        if (id && (id !== actor || passwordHash)) await this.sessions.revokeAccount(client, id)
        return userRow(state)
      })
    } catch (e) {
      if ((e as { code?: string }).code === '23505') throw new ConflictException('Email already registered')
      throw e
    }
  }

  create(principal: Principal, b: CreateUserInput) {
    return this.save(principal, undefined, b, false)
  }

  update(principal: Principal, id: string, b: UserInput) {
    return this.save(principal, id, b, false)
  }

  async permissions(principal: Principal, id: string, b: Partial<UserInput>) {
    await this.save(principal, id, b, true)
  }
}
