import { Controller, Get } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';

@Controller('api/v1/health')
export class V1HealthController {
  @Get()
  health() {
    let version = '0.1.0';
    try {
      const pkg = JSON.parse(
        readFileSync(join(__dirname, '..', '..', '..', 'package.json'), 'utf8'),
      );
      version = pkg.version ?? version;
    } catch {
      /* ignore */
    }
    return {
      ok: true,
      service: 'gabdoc-api',
      version,
      timezone: 'Africa/Libreville',
      serverTime: new Date().toISOString(),
    };
  }
}