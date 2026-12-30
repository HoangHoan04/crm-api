import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { CalendarAccountRepo, CalendarEventRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { NotificationModule } from '../notification';
import { CalendarService } from './calendar.service';

/** K-08: đồng bộ lịch Google, Outlook. */
@ChildModule({
  providers: [CalendarService],
  imports: [
    TypeOrmExModule.forCustomRepository([CalendarAccountRepo, CalendarEventRepo]),
    NotificationModule,
  ],
  exports: [CalendarService],
})
export class CalendarModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
