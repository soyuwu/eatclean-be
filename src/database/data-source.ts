import 'reflect-metadata'
import { DataSource, DataSourceOptions } from 'typeorm'
import { entities } from './entities'
import { join } from 'node:path'

export function databaseOptions(): DataSourceOptions {
  return {
    type: 'postgres',
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT || 5432),
    username: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
    entities,
    migrations: [join(__dirname, 'migrations', '*.js')],
    invalidWhereValuesBehavior: { null: 'throw', undefined: 'throw' },
    synchronize: false,
    migrationsRun: false,
    dropSchema: false,
  }
}

export default new DataSource(databaseOptions())
