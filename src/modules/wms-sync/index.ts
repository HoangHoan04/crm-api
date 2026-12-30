import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { InboxEventRepo, OutboxEventRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ChannelModule } from '../channel';
import { FinanceModule } from '../finance';
import { SalesModule } from '../sales';
import { WmsModule } from '../wms';
import { WmsInboxService } from './inbox.service';
import { WmsOutboxService } from './outbox.service';

/** Hai đầu dây với Kho vận: gửi hộp thư đi, nhận và xử lý hộp thư đến. */
@ChildModule({
  providers: [WmsInboxService, WmsOutboxService],
  imports: [
    TypeOrmExModule.forCustomRepository([InboxEventRepo, OutboxEventRepo]),
    WmsModule,
    SalesModule,
    FinanceModule,
    ChannelModule,
  ],
  exports: [WmsInboxService, WmsOutboxService, WmsModule],
})
export class WmsSyncModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
