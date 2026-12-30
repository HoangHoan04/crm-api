import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CustomerRepo } from '~/repositories';
import { CoreClientService } from '../core-link/core-client.service';
import { CORE_EVENTS } from '../core-link/core-events';
import { CUSTOM_ENTITIES } from './custom-field.service';
import { PRINT_TEMPLATES } from './print-templates';

/** Khai với Core: vai trò, sự kiện, đối tượng có trường tùy chỉnh và mẫu in. Gọi lại không sao. */
@Injectable()
export class CoreDeclareService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CoreDeclareService.name);
  private done = false;
  constructor(
    private readonly customers: CustomerRepo,
    private readonly core: CoreClientService,
  ) {}

  onApplicationBootstrap() {
    void this.run();
  }

  /** Core có thể khởi động sau CRM, nên thử lại tới khi được. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async run() {
    if (this.done || !this.core.enabled) return;
    try {
      const roles = await this.customers.query(
        `SELECT code, name FROM roles WHERE "isDeleted" = false AND code NOT IN ('NPP_PORTAL', 'KH_PORTAL') ORDER BY code`,
      );
      await this.core.call('POST', '/module/declare', {
        version: '2.0.0',
        roles,
        events: CORE_EVENTS,
        customEntities: Object.entries(CUSTOM_ENTITIES).map(([code, e]) => ({
          code,
          name: e.name,
        })),
        printTemplates: PRINT_TEMPLATES,
      });
      this.done = true;
    } catch (e: any) {
      this.logger.warn(`Chưa khai được với Core: ${e?.message}`);
    }
  }
}
