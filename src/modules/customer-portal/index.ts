import { ChildModule } from '~/common/core/decorator';
import { CustomerRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ChannelModule } from '../channel';
import { FinanceModule } from '../finance';
import { NotificationModule } from '../notification';
import { SalesModule } from '../sales';
import { SupportModule } from '../support';
import { CustomerPortalService } from './customer-portal.service';

/** K-14: cổng khách hàng tự xem đơn, công nợ, bảo hành và gửi yêu cầu. */
@ChildModule({
  providers: [CustomerPortalService],
  imports: [
    TypeOrmExModule.forCustomRepository([CustomerRepo]),
    ChannelModule,
    FinanceModule,
    NotificationModule,
    SalesModule,
    SupportModule,
  ],
  exports: [CustomerPortalService],
})
export class CustomerPortalModule {}
