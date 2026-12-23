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
import { NumberSeriesModule } from '../number-series';
import { OpportunityService } from './opportunity.service';

/** NV-04. Cơ hội bán hàng và dự báo. */
@ChildModule({
  providers: [OpportunityService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      OpportunityRepo,
      OpportunityStageLogRepo,
      ReasonCodeRepo,
      SalesStageRepo,
    ]),
    ActionLogModule,
    NumberSeriesModule,
  ],
  exports: [OpportunityService],
})
export class OpportunityModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
