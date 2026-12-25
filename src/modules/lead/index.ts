import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  LeadAssignmentRuleRepo,
  LeadRepo,
  LeadScoringRuleRepo,
  ReasonCodeRepo,
  WebFormRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { CustomerModule } from '../customer';
import { NumberSeriesModule } from '../number-series';
import { OpportunityModule } from '../opportunity';
import { NotificationModule } from '../notification';
import { PrivacyModule } from '../privacy';
import { LeadMonitorService } from './lead-monitor.service';
import { LeadRulesService } from './lead-rules.service';
import { WebFormService } from './web-form.service';
import { LeadService } from './lead.service';

/** NV-02. Tiềm năng. */
@ChildModule({
  providers: [LeadService, LeadRulesService, WebFormService, LeadMonitorService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      LeadRepo,
      ReasonCodeRepo,
      LeadAssignmentRuleRepo,
      LeadScoringRuleRepo,
      WebFormRepo,
    ]),
    ActionLogModule,
    CustomerModule,
    OpportunityModule,
    NumberSeriesModule,
    NotificationModule,
    PrivacyModule,
  ],
  exports: [LeadService, LeadRulesService, WebFormService, LeadMonitorService],
})
export class LeadModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
