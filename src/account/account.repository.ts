import { Injectable, OnModuleInit } from '@nestjs/common'
import type { PoolClient } from 'pg'
import { DatabaseService } from '../database.service'
import type { CheckoutOrderRecord } from '../orders/types'
import type { AccountState } from './account-state'

@Injectable()
export class AccountRepository implements OnModuleInit {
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

  async withSession<T>(
    tokenHash: string,
    write: boolean,
    lockPlans: boolean,
    work: (state: AccountState | undefined, plans?: Record<string, unknown>) => T,
  ) {
    return this.db.transaction(async (client) => {
      const plans = lockPlans
        ? (
            await client.query<{ plans: Record<string, unknown> }>(
              "SELECT data->'plans' AS plans FROM operations WHERE id=1 FOR SHARE",
            )
          ).rows[0].plans
        : undefined
      const lock = write ? 'FOR UPDATE OF a' : ''
      const { rows } = await client.query<{ state: AccountState }>(
        `SELECT a.state FROM accounts a JOIN sessions s ON s.account_id=a.id
        WHERE s.token_hash=$1 AND s.expires_at>now() ${lock}`,
        [tokenHash],
      )
      const state = rows[0]?.state
      const result = await work(state, plans)
      if (write && state) await this.save(client, state.user.id, state)
      return result
    })
  }

  async save(client: PoolClient, id: string, state: AccountState) {
    await client.query('UPDATE accounts SET state=$1 WHERE id=$2', [state, id])
  }

  async lockMatching(client: PoolClient, filter: object) {
    const { rows } = await client.query<{ state: AccountState }>(
      'SELECT state FROM accounts WHERE state @> $1::jsonb FOR UPDATE',
      [JSON.stringify(filter)],
    )
    return rows[0]?.state
  }

  async lockById(client: PoolClient, id: string) {
    return (
      await client.query<{ state: AccountState }>('SELECT state FROM accounts WHERE id=$1 FOR UPDATE', [id])
    ).rows[0]?.state
  }

  async lockWithOrders(client: PoolClient) {
    return (
      await client.query<{ id: string; state: AccountState }>(
        "SELECT id,state FROM accounts WHERE state ? 'orders' ORDER BY id FOR UPDATE",
      )
    ).rows
  }

  async saveIdentity(client: PoolClient, id: string, state: AccountState) {
    await client.query('UPDATE accounts SET email=$1,state=$2 WHERE id=$3', [state.user.email, state, id])
  }

  async create(client: PoolClient, state: AccountState, hash: string) {
    await client.query('INSERT INTO accounts(id,email,password_hash,state) VALUES($1,$2,$3,$4)', [
      state.user.id,
      state.user.email,
      hash,
      state,
    ])
  }

  async careAccounts() {
    const { rows } = await this.db.pool.query<{ state: AccountState }>(
      "SELECT state FROM accounts WHERE state ?| array['orders','consultations','cases']",
    )
    return rows.map((row) => row.state)
  }

  async identities() {
    return (
      await this.db.pool.query<Pick<AccountState, 'user' | 'role'>>(
        `SELECT state->'user' AS "user",state->'role' AS role FROM accounts ORDER BY email`,
      )
    ).rows
  }

  async paidOrders(from: string, to: string, client?: PoolClient) {
    const { rows } = await (client ?? this.db.pool).query<{ record: CheckoutOrderRecord }>(
      `
      SELECT record FROM accounts CROSS JOIN LATERAL jsonb_array_elements(state->'orders') AS orders(record)
      WHERE record->'payment'->>'status'='PAID' AND record->'order'->>'status'<>'CANCELLED'
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(record->'order_deliveries') AS deliveries(d)
        WHERE d->>'delivery_date' BETWEEN $1 AND $2)`,
      [from, to],
    )
    return rows.map((row) => row.record)
  }
}
