import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DatabaseService } from './database.service'
import { databaseOptions } from './database/data-source'

@Module({
  imports: [TypeOrmModule.forRootAsync({ useFactory: databaseOptions })],
  providers: [DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}
