import { Injectable } from '@nestjs/common'
import type { PoolClient } from 'pg'
import type { AccountState } from '../account/account-state'
import { DatabaseService } from '../database.service'

@Injectable()
export class SessionRepository {
  constructor(private readonly db: DatabaseService) {}

  async register(state: AccountState, passwordHash: string, tokenHash: string) {
    const result = await this.db.pool.query(
      `WITH added AS (
      INSERT INTO accounts VALUES ($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id
    ) INSERT INTO sessions(token_hash,account_id) SELECT $5,id FROM added`,
      [state.user.id, state.user.email, passwordHash, state, tokenHash],
    )
    return result.rowCount === 1
  }

  async credentials(email: string) {
    const { rows } = await this.db.pool.query<{ password_hash: string; state: AccountState }>(
      'SELECT password_hash,state FROM accounts WHERE email=$1',
      [email],
    )
    return rows[0]
  }

  async issue(tokenHash: string, accountId: string) {
    await this.db.pool.query('INSERT INTO sessions(token_hash,account_id) VALUES($1,$2)', [
      tokenHash,
      accountId,
    ])
  }

  async revoke(tokenHash: string) {
    await this.db.pool.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash])
  }

  async revokeAccount(client: PoolClient, id: string) {
    await client.query('DELETE FROM sessions WHERE account_id=$1', [id])
  }
}
