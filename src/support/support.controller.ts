import { Body, Controller, Get, Headers, Param, Post, Put } from '@nestjs/common'
import { SupportService } from './support.service'
import type { CreateConsultationRequest, SubmitComplaintRequest, SubmitRefundAccountRequest } from './types'

@Controller()
export class SupportController {
  constructor(private readonly service: SupportService) {}

  @Get('consultations/me')
  consultations(@Headers('authorization') h: string) {
    return this.service.consultations(h)
  }

  @Post('consultations')
  ask(@Headers('authorization') h: string, @Body() b: CreateConsultationRequest) {
    return this.service.ask(h, b)
  }

  @Get('support-cases/me')
  cases(@Headers('authorization') h: string) {
    return this.service.cases(h)
  }

  @Get('support-cases/eligible-deliveries')
  deliveries(@Headers('authorization') h: string) {
    return this.service.deliveries(h)
  }

  @Post('support-cases/complaints')
  complain(@Headers('authorization') h: string, @Body() b: SubmitComplaintRequest) {
    return this.service.complain(h, b)
  }

  @Put('support-cases/:id/refund-account')
  updateBank(
    @Headers('authorization') h: string,
    @Param('id') id: string,
    @Body() b: SubmitRefundAccountRequest,
  ) {
    return this.service.updateBank(h, id, b)
  }
}
