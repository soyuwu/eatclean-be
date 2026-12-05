import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm'
import { isoInstant } from './values'

@Entity('roles')
@Unique('uq_roles_1', ['code'])
@Check('ck_roles_1', "code IN ('CUSTOMER', 'ADMIN', 'CSKH', 'WAREHOUSE', 'KITCHEN', 'PACKER')")
export class RolesEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  code!: string

  @Column('text')
  name!: string
}

@Entity('users')
@Unique('uq_users_1', ['email'])
@Check('ck_users_1', "status IN ('ACTIVE', 'LOCKED', 'DEACTIVATED')")
@Check('ck_users_2', 'email = lower(trim(email))')
export class UsersEntity {
  @PrimaryColumn('text')
  id!: string

  @Column('text')
  role_id!: string

  @ManyToOne('RolesEntity', { nullable: false, onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'role_id', foreignKeyConstraintName: 'fk_users_role' })
  role_relation?: RolesEntity | null

  @Column('text')
  email!: string

  @Column('text')
  password_hash!: string

  @Column('text')
  full_name!: string

  @Column('text', { nullable: true })
  phone!: string | null

  @Column('text')
  status!: string
}

@Entity('sessions')
export class SessionsEntity {
  @PrimaryColumn('text')
  token_hash!: string

  @Column('text')
  account_id!: string

  @ManyToOne('UsersEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'account_id', foreignKeyConstraintName: 'fk_sessions_account' })
  account_relation?: UsersEntity | null

  @Column('timestamptz', { default: () => '(now() + make_interval(days => 7))', transformer: isoInstant })
  expires_at!: string
}

@Entity('password_resets')
@Unique('uq_password_resets_1', ['token_hash'])
export class PasswordResetsEntity {
  @PrimaryColumn('text')
  account_id!: string

  @ManyToOne('UsersEntity', { nullable: false, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'account_id', foreignKeyConstraintName: 'fk_password_resets_account' })
  account_relation?: UsersEntity | null

  @Column('text')
  token_hash!: string

  @Column('timestamptz', { transformer: isoInstant })
  expires_at!: string

  @Column('timestamptz', { default: () => 'now()', transformer: isoInstant })
  issued_at!: string
}
