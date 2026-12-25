import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  CallAgentRepo,
  CallCenterSettingRepo,
  CallListItemRepo,
  CallListRepo,
  CallRecordingLogRepo,
  CallRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { EngagementModule } from '../engagement';
import { LeadModule } from '../lead';
import { NotificationModule } from '../notification';
import { NumberSeriesModule } from '../number-series';
import { PrivacyModule } from '../privacy';
import { CallListService } from './services/call-list.service';
import { CallService } from './services/call.service';

/** NV-15. Tổng đài. */
@ChildModule({
  providers: [CallService, CallListService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      CallRepo,
      CallAgentRepo,
      CallCenterSettingRepo,
      CallRecordingLogRepo,
      CallListRepo,
      CallListItemRepo,
    ]),
    EngagementModule,
    LeadModule,
    NotificationModule,
    NumberSeriesModule,
    PrivacyModule,
  ],
  exports: [CallService, CallListService],
})
export class CallCenterModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
