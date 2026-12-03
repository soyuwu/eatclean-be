import type { ConsultationTicket, SupportCaseDetail } from '../support/types'
import type { CheckoutOrderRecord } from '../orders/types'
import type { Review } from '../orders/detail'
import { Injectable, OnModuleInit, UnauthorizedException, ConflictException, BadRequestException } from '@nestjs/common'
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { DatabaseService } from '../database.service'
import type { AccountOverview, RegisterRequest, LoginRequest } from './types'
import type { CustomerAllergy, TdeeCalculationResult } from '../survey/types'

const derive = promisify(scrypt)
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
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

  async register(body: RegisterRequest) {
    const email = body?.email?.trim().toLowerCase()
    if (!email || !/^\S+@\S+\.\S+$/.test(email) || !body.full_name?.trim() || !body.phone?.trim()
      || typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 256)
      throw new BadRequestException('Invalid registration')
    const id = randomUUID()
    const salt = randomBytes(16).toString('hex')
    const key = await derive(body.password, salt, 64) as Buffer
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
      [id, email, salt + ':' + key.toString('hex'), state, digest(token)])
    if (!result.rowCount) throw new ConflictException('Email already registered')
    return { access_token: token, user: state.user, role: state.role }
  }

  async login(body: LoginRequest) {
    if (typeof body?.email !== 'string' || typeof body.password !== 'string' || body.password.length > 256)
      throw new UnauthorizedException()
    const { rows } = await this.db.pool.query('SELECT password_hash,state FROM accounts WHERE email=$1', [body.email.trim().toLowerCase()])
    const [salt, hash] = (rows[0]?.password_hash ?? 'missing:' + '0'.repeat(128)).split(':')
    const key = await derive(body.password, salt, 64) as Buffer
    if (!timingSafeEqual(key, Buffer.from(hash, 'hex')) || rows[0]?.state.user.status !== 'ACTIVE') throw new UnauthorizedException()
    const { user, role } = rows[0].state
    const token = randomBytes(32).toString('hex')
    await this.db.pool.query('INSERT INTO sessions(token_hash,account_id) VALUES($1,$2)', [digest(token), user.id])
    return { user, role, access_token: token }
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

  async logout(header?: string) {
    if (header?.startsWith('Bearer ')) await this.db.pool.query('DELETE FROM sessions WHERE token_hash=$1', [digest(header.slice(7))])
  }
}



