import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database.module'
import { OperationsRepository } from './operations.repository'

@Module({
  imports: [DatabaseModule],
  providers: [OperationsRepository],
  exports: [OperationsRepository],
})
export class OperationsModule {}
