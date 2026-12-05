import { ConflictException, BadRequestException, Injectable } from '@nestjs/common'
import { DataSource, EntityManager } from 'typeorm'

@Injectable()
export class DatabaseService {
  constructor(readonly source: DataSource) {}

  async transaction<T>(work: (manager: EntityManager) => Promise<T>) {
    try {
      return await this.source.transaction(work)
    } catch (error) {
      const code = (error as { code?: string }).code
      if (code === '23505' || code === '23503') throw new ConflictException('Conflicting record')
      if (code === '23514' || code === '22008' || code === '22007' || code === '22003')
        throw new BadRequestException('Invalid record')
      throw error
    }
  }

  // The original operations lock serialized cutoff, warehouse and fulfillment writers.
  async operationsTransaction<T>(work: (manager: EntityManager) => Promise<T>) {
    return this.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(312, 2)')
      return work(manager)
    })
  }

  async checkConnection() {
    await this.source.query('SELECT 1')
  }
}
