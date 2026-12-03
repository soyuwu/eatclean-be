import { Body,Controller,Get,Headers,Post,Query } from '@nestjs/common'
import { DashboardService } from './dashboard.service'

@Controller('admin')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get('dashboard')
  dashboard(@Headers('authorization') header: string, @Query('delivery_date') date: string) {
    return this.service.dashboard(header, date)
  }

  @Get('planning')
  planning(@Headers('authorization') header: string, @Query('delivery_date') date: string) {
    return this.service.planning(header, date)
  }

  @Post('planning/cutoff')
  cutoff(@Headers('authorization') header: string, @Body('delivery_date') date: string) {
    return this.service.cutoff(header, date)
  }
}
