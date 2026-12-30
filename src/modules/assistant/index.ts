import { ChildModule } from '~/common/core/decorator';
import {
  AppSettingRepo,
  CallRecordingLogRepo,
  CallRepo,
  CallScoreRepo,
  CustomerRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { CoreLinkModule } from '../core-link';
import { AiService } from './ai.service';
import { AssistantService } from './assistant.service';
import { CallScoreService } from './call-score.service';

/** K-12, K-13, K-20: trợ lý AI. Mọi lời gọi AI đi qua Core. */
@ChildModule({
  providers: [AiService, AssistantService, CallScoreService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      AppSettingRepo,
      CallRepo,
      CallRecordingLogRepo,
      CallScoreRepo,
      CustomerRepo,
    ]),
    CoreLinkModule,
  ],
  exports: [AiService, AssistantService, CallScoreService],
})
export class AssistantModule {}
