import { Injectable } from '@nestjs/common'
import { EntityManager } from 'typeorm'
import type { AccountView } from '../account/account-view'
import { DatabaseService } from '../database.service'
import { RolesEntity, UsersEntity } from '../database/auth.entities'

@Injectable()
export class SessionRepository {
  constructor(private readonly db: DatabaseService) {}

  async register(state: AccountView, passwordHash: string, tokenHash: string) {
    return this.db.transaction(async (manager) => {
      const inserted = await manager
        .createQueryBuilder()
        .insert()
        .into(UsersEntity)
        .values({ ...state.user, password_hash: passwordHash })
        .orIgnore()
        .returning('id')
        .execute()
      if (!inserted.raw.length) return false
      await manager.insert('customer_profiles', state.customer_profile!)
      await manager.insert('sessions', { token_hash: tokenHash, account_id: state.user.id })
      return true
    })
  }

  async credentials(email: string) {
    const record = await this.db.source.manager.findOneBy(UsersEntity, { email })
    if (!record) return
    const { password_hash, id, role_id, full_name, phone, status } = record
    const role = await this.db.source.manager.findOneByOrFail(RolesEntity, { id: role_id })
    return {
      password_hash,
      state: {
        user: { id, role_id, email, full_name, phone, status },
        role: { id: role.id, code: role.code, name: role.name },
      },
    }
  }

  async issue(tokenHash: string, accountId: string, passwordHash:string) {
    const result=await this.db.source.query(
      'WITH active AS (SELECT id FROM users WHERE id=$1 AND password_hash=$2 AND status=\'ACTIVE\' FOR SHARE) INSERT INTO sessions(token_hash,account_id) SELECT $3,id FROM active RETURNING account_id',
      [accountId,passwordHash,tokenHash],
    )
    return result.length===1
  }

  async revoke(tokenHash: string) {
    await this.db.source.manager.delete('sessions', { token_hash: tokenHash })
  }

  async revokeAccount(manager: EntityManager, id: string) {
    await manager.delete('sessions', { account_id: id })
  }
}
