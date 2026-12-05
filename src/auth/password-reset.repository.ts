import { Injectable } from '@nestjs/common'
import { DatabaseService } from '../database.service'

@Injectable()
export class PasswordResetRepository {
  constructor(private readonly db: DatabaseService) {}

  async issue(email: string, tokenHash: string) {
    const rows = await this.db.source.query(
      `INSERT INTO password_resets(account_id,token_hash,expires_at)
      SELECT id,$2,now()+interval '20 minutes' FROM users WHERE email=$1 AND status='ACTIVE'
      ON CONFLICT(account_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,issued_at=now()
      WHERE password_resets.issued_at < now()-interval '1 minute' RETURNING account_id`,
      [email, tokenHash],
    )
    return { rowCount: rows.length }
  }

  async discard(tokenHash: string) {
    await this.db.source.manager.delete('password_resets', { token_hash: tokenHash })
  }

  async consume(tokenHash: string, hash: string) {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query(
        `SELECT r.account_id FROM password_resets r JOIN users u ON u.id=r.account_id
        WHERE r.token_hash=$1 AND r.expires_at>now() FOR UPDATE OF u,r`,
        [tokenHash],
      )
      if (!rows.length) return { rowCount: 0 }
      const id = rows[0].account_id
      await manager.delete('password_resets', { account_id: id })
      await manager.delete('sessions', { account_id: id })
      await manager.update('users', id, { password_hash: hash })
      return { rowCount: 1 }
    })
  }
}
