import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { ContactRepo, CustomerMergeRequestRepo, CustomerRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { NumberSeriesModule } from '../number-series';
import { WmsModule } from '../wms';
import { CustomerService } from './customer.service';
import { CustomerMergeService } from './merge.service';

/** NV-03. Khách hàng và liên hệ. */
@ChildModule({
  providers: [CustomerService, CustomerMergeService],
  imports: [
    TypeOrmExModule.forCustomRepository([CustomerRepo, ContactRepo, CustomerMergeRequestRepo]),
    ActionLogModule,
    NumberSeriesModule,
    WmsModule,
  ],
  exports: [CustomerService, CustomerMergeService],
})
export class CustomerModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
