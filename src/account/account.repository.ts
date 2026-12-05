import { SurveyResultsEntity } from '../database/survey.entities'
import { Injectable } from '@nestjs/common'
import { EntityManager, In } from 'typeorm'
import { DatabaseService } from '../database.service'
import { rows, omit, writeChanges } from '../database/rows'
import { loadOrders, orderRows } from '../orders/order.repository'
import { loadCases } from '../support/case.repository'
import type { AccountView, AccountScope } from './account-view'

const owners = {
  consultation: 'SELECT user_id FROM consultations WHERE id=$1',
  order:
    'SELECT p.user_id FROM orders o JOIN customer_profiles p ON p.id=o.customer_profile_id WHERE o.id=$1',
  delivery:
    'SELECT p.user_id FROM order_deliveries d JOIN orders o ON o.id=d.order_id JOIN customer_profiles p ON p.id=o.customer_profile_id WHERE d.id=$1',
  case: 'SELECT p.user_id FROM support_cases c JOIN orders o ON o.id=c.order_id JOIN customer_profiles p ON p.id=o.customer_profile_id WHERE c.id=$1',
  refund:
    'SELECT p.user_id FROM refunds f JOIN support_cases c ON c.id=f.support_case_id JOIN orders o ON o.id=c.order_id JOIN customer_profiles p ON p.id=o.customer_profile_id WHERE f.id=$1',
}
export type OwnerLookup = { kind: keyof typeof owners; id: string }

async function accountView(manager: EntityManager, id: string, scope: AccountScope): Promise<AccountView> {
  const [user] = await rows(manager, 'users', {
    where: { id },
    select: ['id', 'role_id', 'email', 'full_name', 'phone', 'status'],
  })
  const [role] = await rows(manager, 'roles', { where: { id: user.role_id } })
  const [profile] =
    scope === 'identity' ? [] : await rows(manager, 'customer_profiles', { where: { user_id: id } })
  const consultations =
    scope === 'care' || scope === 'consultations'
      ? await rows(manager, 'consultations', {
          where: { user_id: id },
          order: { created_at: 'DESC', id: 'ASC' },
        })
      : []
  const where = { customer_profile_id: profile?.id }
  const addresses =
    profile && scope === 'profile'
      ? await rows(manager, 'customer_addresses', { where, order: { display_order: 'ASC' } })
      : []
  const allergies =
    profile && ['profile', 'survey'].includes(scope)
      ? await rows(manager, 'customer_allergies', { where })
      : []
  const survey = profile && scope === 'survey' ? await manager.findOneBy(SurveyResultsEntity, where) : null
  const headers =
    profile && ['orders', 'care'].includes(scope)
      ? await rows(manager, 'orders', { where, order: { placed_at: 'DESC', id: 'ASC' } })
      : []
  const orders = await loadOrders(manager, headers)
  const dishIds = orders.flatMap((r) => r.order_items.flatMap((i) => (i.dish_id ? [i.dish_id] : [])))
  const dishCalories = Object.fromEntries(
    (dishIds.length
      ? await rows(manager, 'dishes', { select: ['id', 'kcal'], where: { id: In(dishIds) } })
      : []
    ).map((d) => [d.id, d.kcal]),
  )
  const cases = scope === 'care' ? await loadCases(manager, orders) : []
  const reviews =
    profile && ['orders', 'care'].includes(scope) ? await rows(manager, 'reviews', { where }) : []
  return {
    user,
    role,
    dishCalories,
    customer_profile: profile ?? null,
    addresses: addresses.map((a) => omit(a, 'display_order')),
    allergies,
    survey: survey?.result ?? null,
    consultations,
    orders,
    cases,
    reviews,
  } as AccountView
}

function accountRows(state: AccountView) {
  const cases = state.cases ?? []
  return {
    users: [state.user],
    customer_profiles: state.customer_profile ? [state.customer_profile] : [],
    customer_addresses: state.addresses
      .map((a, display_order) => ({ ...a, display_order }))
      .sort((a, b) => Number(a.is_default) - Number(b.is_default)),
    customer_allergies: state.allergies,
    survey_results: state.survey
      ? [{ customer_profile_id: state.customer_profile!.id, result: state.survey }]
      : [],
    ...orderRows(state.orders ?? []),
    reviews: state.reviews ?? [],
    consultations: state.consultations ?? [],
    support_cases: cases,
    support_case_items: cases.flatMap((c) => c.items),
    refunds: cases.flatMap((c) => c.refunds),
  }
}

@Injectable()
export class AccountRepository {
  constructor(private readonly db: DatabaseService) {}

  async withSession<T>(
    scope: AccountScope,
    tokenHash: string,
    write: boolean,
    lockPlans: boolean,
    work: (
      state: AccountView | undefined,
      plans: Record<string, unknown> | undefined,
      manager: EntityManager,
    ) => T | Promise<T>,
  ) {
    return this.db.transaction(async (manager) => {
      if (lockPlans) await manager.query('SELECT pg_advisory_xact_lock_shared(312, 2)')
      const lock = write ? 'FOR UPDATE OF u FOR SHARE OF s' : 'FOR SHARE OF u,s'
      const [user] = await manager.query(
        `SELECT u.id FROM users u JOIN sessions s ON s.account_id=u.id
        WHERE s.token_hash=$1 AND s.expires_at>now() ${lock}`,
        [tokenHash],
      )
      if (!user) return work(undefined, undefined, manager)
      const state = await accountView(manager, user.id, scope)
      const original = write ? structuredClone(state) : undefined
      const plans = lockPlans
        ? Object.fromEntries(
            (await rows(manager, 'delivery_day_plans', { select: ['delivery_date'] })).map((p) => [
              p.delivery_date,
              true,
            ]),
          )
        : undefined
      const result = await work(state, plans, manager)
      if (original) await this.save(manager, original, state)
      return result
    })
  }

  async save(manager: EntityManager, before: AccountView, after: AccountView) {
    const previous = accountRows(before),
      next = accountRows(after)
    for (const table of Object.keys(next) as (keyof typeof next)[]) {
      if (table === 'payments') {
        for (const record of after.orders ?? []) {
          const payment = record.payment
          if (previous.payments.some((p) => p.id === payment.id)) continue
          await manager.query('SELECT pg_advisory_xact_lock(312, 3)')
          const [allocation] = await manager.query(
            'SELECT greatest($1::bigint,coalesce(max(payos_order_code),0)+1) AS code FROM payments',
            [Date.now()],
          )
          payment.payos_order_code = Number(allocation.code)
          const attempt = (await manager.countBy('payments', { order_id: payment.order_id })) + 1
          await manager.insert('payments', { ...payment, attempt })
        }
        const known = next.payments.filter((p) => previous.payments.some((old) => old.id === p.id))
        await writeChanges(
          manager,
          table,
          previous.payments.filter((p) => known.some((k) => k.id === p.id)),
          known,
        )
      } else await writeChanges(manager, table, previous[table], next[table])
    }
  }

  async lockMatching(manager: EntityManager, lookup: OwnerLookup) {
    const [row] = await manager.query(owners[lookup.kind], [lookup.id])
    return row
      ? this.lockById(manager, row.user_id, lookup.kind === 'consultation' ? 'consultations' : 'care')
      : undefined
  }

  async lockById(manager: EntityManager, id: string, scope: AccountScope = 'identity') {
    const locked = await manager.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [id])
    return locked.length ? accountView(manager, id, scope) : undefined
  }

  async lockWithOrders(manager: EntityManager) {
    const ids = await manager.query(`SELECT u.id FROM users u WHERE EXISTS
      (SELECT 1 FROM customer_profiles p JOIN orders o ON o.customer_profile_id=p.id WHERE p.user_id=u.id)
      ORDER BY u.id FOR UPDATE`)
    const result = []
    for (const { id } of ids) result.push({ id, state: await accountView(manager, id, 'orders') })
    return result
  }

  async create(manager: EntityManager, state: AccountView, hash: string) {
    await manager.insert('users', { ...state.user, password_hash: hash })
    if (state.customer_profile) await manager.insert('customer_profiles', state.customer_profile)
  }

  async careAccounts() {
    return this.db.source.transaction('REPEATABLE READ', async (manager) => {
      const ids = await manager.query(`SELECT user_id FROM consultations UNION
        SELECT p.user_id FROM customer_profiles p JOIN orders o ON o.customer_profile_id=p.id ORDER BY user_id`)
      const result: AccountView[] = []
      for (const { user_id } of ids) result.push(await accountView(manager, user_id, 'care'))
      return result
    })
  }

  async identities() {
    const users = await rows(this.db.source.manager, 'users', {
      select: ['id', 'role_id', 'email', 'full_name', 'phone', 'status'],
      order: { email: 'ASC' },
    })
    const roles = await rows(this.db.source.manager, 'roles')
    return users.map((user) => ({ user, role: roles.find((r) => r.id === user.role_id)! }))
  }

  async paidOrders(from: string, to: string, manager = this.db.source.manager) {
    const ids = await manager.query(
      `SELECT DISTINCT o.id FROM orders o JOIN payments p ON p.order_id=o.id
      JOIN order_deliveries d ON d.order_id=o.id WHERE p.status='PAID' AND o.status<>'CANCELLED' AND d.delivery_date BETWEEN $1 AND $2`,
      [from, to],
    )
    return loadOrders(
      manager,
      await rows(manager, 'orders', { where: { id: In(ids.map((r: { id: string }) => r.id)) } }),
    )
  }
}
