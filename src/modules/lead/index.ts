import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { LeadRepo, ReasonCodeRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { CustomerModule } from '../customer';
import { NumberSeriesModule } from '../number-series';
import { OpportunityModule } from '../opportunity';
import { LeadService } from './lead.service';

/** NV-02. Tiềm năng. */
@ChildModule({
  providers: [LeadService],
  imports: [
    TypeOrmExModule.forCustomRepository([LeadRepo, ReasonCodeRepo]),
    ActionLogModule,
    CustomerModule,
    OpportunityModule,
    NumberSeriesModule,
  ],
  exports: [LeadService],
})
export class LeadModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
