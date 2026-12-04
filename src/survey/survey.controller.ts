import { Body, Controller, Get, Headers, HttpCode, Post } from '@nestjs/common'
import { SurveyService } from './survey.service'
import type { TdeeSurveyInput } from './types'

@Controller()
export class SurveyController {
  constructor(private readonly service: SurveyService) {}

  @Get('tdee/bootstrap')
  bootstrap(@Headers('authorization') h: string) {
    return this.service.bootstrap(h)
  }

  @Post('tdee/calculate')
  calculate(@Headers('authorization') h: string, @Body() input: TdeeSurveyInput) {
    return this.service.calculate(h, input)
  }

  @Post('tdee/reset')
  @HttpCode(204)
  reset(@Headers('authorization') h: string) {
    return this.service.reset(h)
  }
}
