import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database.module'
import { OperationsService } from './operations.service'

@Module({
  imports: [DatabaseModule],
  providers: [OperationsService],
  exports: [OperationsService],
})
export class OperationsModule {}
