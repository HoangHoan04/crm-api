import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  OpportunityRepo,
  OpportunityStageLogRepo,
  ReasonCodeRepo,
  SalesStageRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { NotificationModule } from '../notification';
import { NumberSeriesModule } from '../number-series';
import { OpportunityPoolService } from './opportunity-pool.service';
import { OpportunityService } from './opportunity.service';

/** NV-04. Cơ hội bán hàng và dự báo. */
@ChildModule({
  providers: [OpportunityService, OpportunityPoolService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      OpportunityRepo,
      OpportunityStageLogRepo,
      ReasonCodeRepo,
      SalesStageRepo,
    ]),
    ActionLogModule,
    NumberSeriesModule,
    NotificationModule,
  ],
  exports: [OpportunityService, OpportunityPoolService],
})
export class OpportunityModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
