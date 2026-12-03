import { Injectable,OnApplicationShutdown } from '@nestjs/common'
import { Pool,type PoolClient } from 'pg'

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  readonly pool = new Pool({ connectionTimeoutMillis: 2000, statement_timeout: 2000 });

  constructor() {
    this.pool.on('error', (error: Error) => console.error('Idle PostgreSQL connection', error.message));
  }

  async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await work(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async checkConnection(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
