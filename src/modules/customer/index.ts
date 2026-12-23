import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { ContactRepo, CustomerRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { NumberSeriesModule } from '../number-series';
import { CustomerService } from './customer.service';

/** NV-03. Khách hàng và liên hệ. */
@ChildModule({
  providers: [CustomerService],
  imports: [
    TypeOrmExModule.forCustomRepository([CustomerRepo, ContactRepo]),
    ActionLogModule,
    NumberSeriesModule,
  ],
  exports: [CustomerService],
})
export class CustomerModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
