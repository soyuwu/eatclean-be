import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common'
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import type { AccountView } from '../account/account-view'
import { AccountService } from '../account/account.service'
import type { LoginRequest, RegisterRequest } from '../account/types'
import { deriveKey, digest, hashPassword } from './credentials'
import { SessionRepository } from './session.repository'

@Injectable()
export class AuthService {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly accounts: AccountService,
  ) {}

  principal(header?: string) {
    return this.accounts.access('identity',header, ({ user, role }) => ({ id: user.id, role: role.code }))
  }

  async register(body: RegisterRequest) {
    const email = body?.email?.trim().toLowerCase()
    if (
      !email ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      !body.full_name?.trim() ||
      !body.phone?.trim() ||
      typeof body.password !== 'string' ||
      body.password.length < 8 ||
      body.password.length > 256
    )
      throw new BadRequestException('Invalid registration')
    const id = randomUUID()
    const passwordHash = await hashPassword(body.password)
    const state: AccountView = {
      user: {
        id,
        email,
        role_id: 'customer',
        full_name: body.full_name.trim(),
        phone: body.phone.trim(),
        status: 'ACTIVE',
      },
      role: { id: 'customer', code: 'CUSTOMER', name: 'Khách hàng' },
      customer_profile: {
        id: randomUUID(),
        user_id: id,
        birth_date: null,
        height_cm: null,
        weight_kg: null,
        gender: null,
        activity_level: null,
        goal: null,
      },
      addresses: [],
      allergies: [],
      survey: null,
    }
    const token = randomBytes(32).toString('hex')
    if (!(await this.sessions.register(state, passwordHash, digest(token))))
      throw new ConflictException('Email already registered')
    return { access_token: token, user: state.user, role: state.role }
  }

  async login(body: LoginRequest) {
    if (typeof body?.email !== 'string' || typeof body.password !== 'string' || body.password.length > 256)
      throw new UnauthorizedException()
    const account = await this.sessions.credentials(body.email.trim().toLowerCase())
    const [salt, hash] = (account?.password_hash ?? 'missing:' + '0'.repeat(128)).split(':')
    const key = (await deriveKey(body.password, salt, 64)) as Buffer
    if (!timingSafeEqual(key, Buffer.from(hash, 'hex')) || account?.state.user.status !== 'ACTIVE')
      throw new UnauthorizedException()
    const { user, role } = account.state
    const token = randomBytes(32).toString('hex')
    if (!await this.sessions.issue(digest(token), user.id, account.password_hash)) throw new UnauthorizedException()
    return { user, role, access_token: token }
  }

  async me(header: string) {
    return this.accounts.readOptional('identity',
      header,
      ({ user, role }) => ({ user, role, access_token: header.slice(7) }),
      null,
    )
  }

  async logout(header?: string) {
    if (header?.startsWith('Bearer ')) await this.sessions.revoke(digest(header.slice(7)))
  }
}
