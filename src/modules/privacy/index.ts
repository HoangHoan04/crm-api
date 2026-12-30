import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  BusinessCalendarRepo,
  CampaignMemberRepo,
  CampaignRepo,
  ConsentEventRepo,
  ConsentRepo,
  ContactRepo,
  CustomerRepo,
  DataSubjectRequestRepo,
  DoNotContactRepo,
  LeadRepo,
  MessageLogRepo,
  SendingRuleRepo,
  TicketRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { WmsModule } from '../wms';
import { ActionLogModule } from '../action-log';
import { NumberSeriesModule } from '../number-series';
import { SupportModule } from '../support';
import { CampaignService } from './services/campaign.service';
import { ConsentService } from './services/consent.service';
import { DataRequestService } from './services/data-request.service';
import { DncService } from './services/dnc.service';
import { MessageProviderService } from './services/message-provider.service';
import { MessagingService } from './services/messaging.service';
import { SendingRuleService } from './services/sending-rule.service';
import { SubjectService } from './services/subject.service';

/** CRM-07: dữ liệu cá nhân — đồng ý, danh sách không quảng cáo, giới hạn gửi, chiến dịch, yêu cầu của chủ thể dữ liệu. */
@ChildModule({
  providers: [
    SubjectService,
    ConsentService,
    DncService,
    SendingRuleService,
    MessageProviderService,
    MessagingService,
    CampaignService,
    DataRequestService,
  ],
  imports: [
    TypeOrmExModule.forCustomRepository([
      ConsentRepo,
      ConsentEventRepo,
      DoNotContactRepo,
      SendingRuleRepo,
      CampaignRepo,
      CampaignMemberRepo,
      MessageLogRepo,
      DataSubjectRequestRepo,
      CustomerRepo,
      ContactRepo,
      LeadRepo,
      TicketRepo,
      BusinessCalendarRepo,
    ]),
    ActionLogModule,
    WmsModule,
    NumberSeriesModule,
    SupportModule,
  ],
  exports: [
    SubjectService,
    ConsentService,
    DncService,
    SendingRuleService,
    MessagingService,
    CampaignService,
    DataRequestService,
  ],
})
export class PrivacyModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
