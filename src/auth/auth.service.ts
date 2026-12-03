import { Injectable, BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common'
import { randomBytes,randomUUID,timingSafeEqual } from 'node:crypto'
import { AccountService,type AccountState } from '../account/account.service'
import type { LoginRequest,RegisterRequest } from '../account/types'
import { DatabaseService } from '../database.service'
import { deriveKey,digest,hashPassword } from './credentials'

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService, private readonly accounts: AccountService) {}

  principal(header?: string) {
    return this.accounts.access(header, ({user,role}) => ({id: user.id, role: role.code}))
  }

  async register(body: RegisterRequest) {
    const email = body?.email?.trim().toLowerCase()
    if (!email || !/^\S+@\S+\.\S+$/.test(email) || !body.full_name?.trim() || !body.phone?.trim()
      || typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 256)
      throw new BadRequestException('Invalid registration')
    const id = randomUUID()
    const passwordHash = await hashPassword(body.password)
    const state: AccountState = {
      user: { id, email, role_id: 'customer', full_name: body.full_name.trim(), phone: body.phone.trim(), status: 'ACTIVE' },
      role: { id: 'customer', code: 'CUSTOMER', name: 'Khách hàng' },
      customer_profile: { id: randomUUID(), user_id: id, birth_date: null, height_cm: null, weight_kg: null, gender: null, activity_level: null, goal: null },
      addresses: [], allergies: [], survey: null,
    }
    const token = randomBytes(32).toString('hex')
    const result = await this.db.pool.query(`WITH added AS (
      INSERT INTO accounts VALUES ($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id
    ) INSERT INTO sessions(token_hash,account_id) SELECT $5,id FROM added`,
      [id, email, passwordHash, state, digest(token)])
    if (!result.rowCount) throw new ConflictException('Email already registered')
    return { access_token: token, user: state.user, role: state.role }
  }

  async login(body: LoginRequest) {
    if (typeof body?.email !== 'string' || typeof body.password !== 'string' || body.password.length > 256)
      throw new UnauthorizedException()
    const { rows } = await this.db.pool.query('SELECT password_hash,state FROM accounts WHERE email=$1', [body.email.trim().toLowerCase()])
    const [salt, hash] = (rows[0]?.password_hash ?? 'missing:' + '0'.repeat(128)).split(':')
    const key = await deriveKey(body.password, salt, 64) as Buffer
    if (!timingSafeEqual(key, Buffer.from(hash, 'hex')) || rows[0]?.state.user.status !== 'ACTIVE') throw new UnauthorizedException()
    const { user, role } = rows[0].state
    const token = randomBytes(32).toString('hex')
    await this.db.pool.query('INSERT INTO sessions(token_hash,account_id) VALUES($1,$2)', [digest(token), user.id])
    return { user, role, access_token: token }
  }

  async me(header: string) {
    return this.accounts.readOptional(header, ({user,role}) => ({user,role,access_token:header.slice(7)}), null)
  }

  async logout(header?: string) {
    if (header?.startsWith('Bearer ')) await this.db.pool.query('DELETE FROM sessions WHERE token_hash=$1', [digest(header.slice(7))])
  }
}
