import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  ChannelEventRepo,
  InboxChannelRepo,
  InboxConversationRepo,
  InboxMessageRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { CustomerModule } from '../customer';
import { LeadModule } from '../lead';
import { NotificationModule } from '../notification';
import { InboxChannelService } from './channel.service';
import { InboxService } from './inbox.service';
import { InboxIntakeService } from './intake.service';
import { WebChatService } from './web-chat.service';

/** K-05, K-10, K-19: hộp thư chung Facebook, Zalo OA, chat website; khách từ quảng cáo Facebook. */
@ChildModule({
  providers: [InboxChannelService, InboxIntakeService, InboxService, WebChatService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      InboxChannelRepo,
      InboxConversationRepo,
      InboxMessageRepo,
      ChannelEventRepo,
    ]),
    CustomerModule,
    LeadModule,
    NotificationModule,
  ],
  exports: [InboxChannelService, InboxIntakeService, InboxService, WebChatService],
})
export class InboxModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
