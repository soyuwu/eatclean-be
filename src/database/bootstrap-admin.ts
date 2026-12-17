import type { DataSource, EntityManager, ObjectLiteral } from 'typeorm'
import { randomUUID } from 'node:crypto'
import { hashPassword } from '../auth/credentials'

export async function bootstrapAdmin(
  source: DataSource,
  input: { email: string; name: string; password: string },
) {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Invalid bootstrap admin email')
  if (!name) throw new Error('Bootstrap admin name is required')
  if (input.password.length < 8 || input.password.length > 256)
    throw new Error('Bootstrap admin password must contain 8 to 256 characters')

  await source.transaction(async (manager: EntityManager) => {
    await manager.query('SELECT pg_advisory_xact_lock(312, 3)')
    const role = await manager.findOneBy<ObjectLiteral>('roles', { id: 'admin' })
    if (role?.code !== 'ADMIN')
      throw new Error('Production roles are missing; run migrations and seed before bootstrapping admin')
    if (await manager.countBy('users', { role_id: 'admin' }))
      throw new Error('An admin account already exists; bootstrap is disabled')
    if (await manager.countBy('users', { email }))
      throw new Error('Bootstrap admin email is already in use')

    const id = randomUUID()
    await manager.insert('users', {
      id,
      email,
      role_id: 'admin',
      password_hash: await hashPassword(input.password),
      full_name: name,
      phone: null,
      status: 'ACTIVE',
    })
    await manager.insert('customer_profiles', { id: randomUUID(), user_id: id })
  })
}
