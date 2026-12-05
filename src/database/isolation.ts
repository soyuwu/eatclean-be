import type { EntityManager } from 'typeorm'

export async function requireIsolatedDatabase(manager: EntityManager) {
  const options = manager.connection.options
  const name = String(options.database)
  if (
    options.type !== 'postgres' ||
    !['test', 'development'].includes(process.env.NODE_ENV ?? '') ||
    !['127.0.0.1', 'localhost', '::1'].includes(options.host ?? '') ||
    !/^eatclean_[a-z0-9_]+_(test|dev)$/.test(name)
  ) {
    throw new Error('Use a loopback EatClean development or test database for this operation.')
  }
  const [target] = await manager.query(`SELECT current_database() AS name,
    shobj_description(oid, 'pg_database') AS marker FROM pg_database WHERE datname=current_database()`)
  if (target?.name !== name || target?.marker !== 'EatClean isolated fixture') {
    throw new Error('Database must carry the EatClean isolated fixture marker.')
  }
}
