import { Body, Controller, Get, Post, Query } from '@nestjs/common'
import { Roles } from '../auth/authorization'
import { DashboardService } from './dashboard.service'

@Controller('admin')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Roles('ADMIN')
  @Get('dashboard')
  dashboard(@Query('delivery_date') date: string, @Query('kpi_month') kpiMonth?: string) {
    return this.service.dashboard(date, kpiMonth)
  }

  @Roles('ADMIN', 'KITCHEN', 'WAREHOUSE')
  @Get('planning')
  planning(@Query('delivery_date') date: string) {
    return this.service.planning(date)
  }

  @Roles('ADMIN')
  @Post('planning/cutoff')
  cutoff(@Body('delivery_date') date: string) {
    return this.service.cutoff(date)
  }
}
