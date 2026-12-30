import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  AppSettingRepo,
  PurchaseForecastRepo,
  RecurringOrderRepo,
  RecurringOrderRunRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { EngagementModule } from '../engagement';
import { NotificationModule } from '../notification';
import { NumberSeriesModule } from '../number-series';
import { SalesModule } from '../sales';
import { RecurringOrderService } from './recurring.service';
import { ReorderService } from './reorder.service';

/** K-15, K-16: đơn định kỳ và dự đoán mua lại. */
@ChildModule({
  providers: [RecurringOrderService, ReorderService],
  imports: [
    TypeOrmExModule.forCustomRepository([
      RecurringOrderRepo,
      RecurringOrderRunRepo,
      PurchaseForecastRepo,
      AppSettingRepo,
    ]),
    EngagementModule,
    NotificationModule,
    NumberSeriesModule,
    SalesModule,
  ],
  exports: [RecurringOrderService, ReorderService],
})
export class RecurringModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
