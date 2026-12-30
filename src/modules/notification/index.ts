import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { NotificationRepo, UserDeviceRepo, WebPushSubscriptionRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { CoreLinkModule } from '../core-link';
import { NotificationService } from './services/notification.service';

/** Hộp thông báo và thông báo đẩy ra điện thoại. */
@ChildModule({
  providers: [NotificationService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      NotificationRepo,
      UserDeviceRepo,
      WebPushSubscriptionRepo,
    ]),
    CoreLinkModule,
  ],
  exports: [NotificationService],
})
export class NotificationModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
