import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { ok: true, service: 'gabdoc-api', serverTime: new Date().toISOString() };
  }
}