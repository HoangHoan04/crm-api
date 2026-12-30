import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { CallCenterModule } from '../call-center';
import { ChannelModule } from '../channel';
import { FinanceModule } from '../finance';
import { InboxModule } from '../inbox';
import { PublicInboxController } from '../inbox/public-inbox.controller';
import { LeadModule } from '../lead';
import { KnowledgeModule } from '../knowledge';
import { PublicHelpController } from '../knowledge/kb.controllers';
import { SurveyModule } from '../survey';
import { PublicNpsController } from '../survey/nps.controllers';
import { SalesModule } from '../sales';
import { PublicQuoteController } from '../sales/controllers/public-quote.controller';
import { PrivacyModule } from '../privacy';
import { WmsSyncModule } from '../wms-sync';
import { WmsPublicController } from '../wms-sync/wms.controllers';
import { PublicController } from './public.controller';

@ChildModule({
  prefix: 'public',
  controllers: [
    PublicController,
    WmsPublicController,
    PublicInboxController,
    PublicQuoteController,
    PublicHelpController,
    PublicNpsController,
  ],
  imports: [
    LeadModule,
    PrivacyModule,
    CallCenterModule,
    ChannelModule,
    FinanceModule,
    WmsSyncModule,
    InboxModule,
    SalesModule,
    KnowledgeModule,
    SurveyModule,
  ],
})
export class PublicModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
