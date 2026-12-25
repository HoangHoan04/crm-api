import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  AbTestRepo,
  AttributionSettingRepo,
  AutomationEnrollmentRepo,
  AutomationScenarioRepo,
  AutomationStepLogRepo,
  AutomationVersionRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { EngagementModule } from '../engagement';
import { LeadModule } from '../lead';
import { NumberSeriesModule } from '../number-series';
import { PrivacyModule } from '../privacy';
import { MeasureService } from './services/measure.service';
import { AutomationRunner } from './services/runner.service';
import { ScenarioService } from './services/scenario.service';

/** NV-16. Tiếp thị tự động. */
@ChildModule({
  providers: [ScenarioService, AutomationRunner, MeasureService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      AutomationScenarioRepo,
      AutomationVersionRepo,
      AutomationEnrollmentRepo,
      AutomationStepLogRepo,
      AbTestRepo,
      AttributionSettingRepo,
    ]),
    EngagementModule,
    LeadModule,
    NumberSeriesModule,
    PrivacyModule,
  ],
  exports: [ScenarioService, AutomationRunner, MeasureService],
})
export class AutomationModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
