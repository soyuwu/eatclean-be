import { Injectable } from '@nestjs/common'
import { DatabaseService } from '../database.service'

@Injectable()
export class PasswordResetRepository {
  constructor(private readonly db: DatabaseService) {}

  async issue(email: string, tokenHash: string) {
    return this.db.pool.query(
      `INSERT INTO password_resets(account_id,token_hash,expires_at)
      SELECT id,$2,now()+interval '20 minutes' FROM accounts WHERE email=$1 AND state->'user'->>'status'='ACTIVE'
      ON CONFLICT(account_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,issued_at=now()
      WHERE password_resets.issued_at < now()-interval '1 minute'`,
      [email, tokenHash],
    )
  }

  async discard(tokenHash: string) {
    await this.db.pool.query('DELETE FROM password_resets WHERE token_hash=$1', [tokenHash])
  }

  async consume(tokenHash: string, hash: string) {
    return this.db.pool.query(
      `WITH used AS (DELETE FROM password_resets WHERE token_hash=$1 AND expires_at>now() RETURNING account_id),
      revoked AS (DELETE FROM sessions WHERE account_id IN (SELECT account_id FROM used))
      UPDATE accounts SET password_hash=$2 WHERE id IN (SELECT account_id FROM used)`,
      [tokenHash, hash],
    )
  }
}
