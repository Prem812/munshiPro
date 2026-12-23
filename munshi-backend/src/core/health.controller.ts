import { Controller, Get } from '@nestjs/common';
import { Public } from './http.js';
import { PrismaService } from './prisma.service.js';

@Controller()
export class HealthController {
  constructor(private db: PrismaService) {}
  @Get('health') @Public()
  async health() { await this.db.$queryRaw`SELECT 1`; return { ok: true }; }
}
