import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { ForecastSnapshotRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { ReportService } from './services/report.service';

/** CRM-13: báo cáo, chỉ số, xuất dữ liệu có nhật ký. */
@ChildModule({
  providers: [ReportService],
  imports: [TypeOrmExModule.forCustomRepository([ForecastSnapshotRepo]), ActionLogModule],
  exports: [ReportService],
})
export class ReportModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
