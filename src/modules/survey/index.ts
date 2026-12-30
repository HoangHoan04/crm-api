import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { NpsInviteRepo, NpsSurveyRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { AppSettingModule } from '../app-setting';
import { EngagementModule } from '../engagement';
import { NotificationModule } from '../notification';
import { PrivacyModule } from '../privacy';
import { NpsService } from './nps.service';

/** K-11: khảo sát NPS. */
@ChildModule({
  providers: [NpsService],
  imports: [
    TypeOrmExModule.forCustomRepository([NpsSurveyRepo, NpsInviteRepo]),
    AppSettingModule,
    EngagementModule,
    NotificationModule,
    PrivacyModule,
  ],
  exports: [NpsService],
})
export class SurveyModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
