import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  ActivityRepo,
  AppSettingRepo,
  CustomerRfmRepo,
  CustomerTierLogRepo,
  LoyaltyLedgerRepo,
  LoyaltyProgramRepo,
  MembershipTierRepo,
  OpportunityRepo,
  RfmRunRepo,
  RouteRepo,
  RouteStopRepo,
  UploadedFileRepo,
  VisitRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { NotificationModule } from '../notification';
import { NumberSeriesModule } from '../number-series';
import { SupportModule } from '../support';
import { ActivityService } from './services/activity.service';
import { FileService } from './services/file.service';
import { LoyaltyService } from './services/loyalty.service';
import { RfmService } from './services/rfm.service';
import { RouteService } from './services/route.service';
import { TierService } from './services/tier.service';

const services = [
  ActivityService,
  RouteService,
  FileService,
  RfmService,
  LoyaltyService,
  TierService,
];

/** CRM-11, CRM-12: hoạt động, đi tuyến, giữ chân khách (RFM), tích điểm. */
@ChildModule({
  providers: services,
  imports: [
    TypeOrmExModule.forCustomRepository([
      ActivityRepo,
      OpportunityRepo,
      RouteRepo,
      RouteStopRepo,
      VisitRepo,
      UploadedFileRepo,
      RfmRunRepo,
      CustomerRfmRepo,
      LoyaltyProgramRepo,
      LoyaltyLedgerRepo,
      MembershipTierRepo,
      CustomerTierLogRepo,
      AppSettingRepo,
    ]),
    NumberSeriesModule,
    NotificationModule,
    SupportModule,
  ],
  exports: services,
})
export class EngagementModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
