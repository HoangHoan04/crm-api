import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  ActivityRepo,
  CustomerRfmRepo,
  LoyaltyLedgerRepo,
  LoyaltyProgramRepo,
  OpportunityRepo,
  RfmRunRepo,
  RouteRepo,
  RouteStopRepo,
  UploadedFileRepo,
  VisitRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { NumberSeriesModule } from '../number-series';
import { ActivityService } from './services/activity.service';
import { FileService } from './services/file.service';
import { LoyaltyService } from './services/loyalty.service';
import { RfmService } from './services/rfm.service';
import { RouteService } from './services/route.service';

const services = [ActivityService, RouteService, FileService, RfmService, LoyaltyService];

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
    ]),
    NumberSeriesModule,
  ],
  exports: services,
})
export class EngagementModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
