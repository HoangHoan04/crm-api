import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  BusinessCalendarRepo,
  BusinessHolidayRepo,
  SlaPolicyRepo,
  TicketCommentRepo,
  TicketPauseRepo,
  TicketRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { EmailModule } from '../email';
import { NotificationModule } from '../notification';
import { NumberSeriesModule } from '../number-series';
import { CalendarService } from './services/calendar.service';
import { SlaMonitorService } from './services/sla-monitor.service';
import { SlaPolicyService } from './services/sla-policy.service';
import { TicketService } from './services/ticket.service';

/** CRM-06: chăm sóc khách hàng — phiếu yêu cầu, SLA theo lịch làm việc. */
@ChildModule({
  providers: [CalendarService, SlaPolicyService, TicketService, SlaMonitorService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      BusinessCalendarRepo,
      BusinessHolidayRepo,
      SlaPolicyRepo,
      TicketRepo,
      TicketPauseRepo,
      TicketCommentRepo,
    ]),
    ActionLogModule,
    NumberSeriesModule,
    EmailModule,
    NotificationModule,
  ],
  exports: [TicketService, CalendarService, SlaPolicyService],
})
export class SupportModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
