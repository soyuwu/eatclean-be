import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { DatabaseService } from './database.service';
import { HealthController } from './health.controller';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [HealthController],
  providers: [DatabaseService],
})
export class AppModule {}
