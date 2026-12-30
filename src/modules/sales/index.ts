import { EngagementModule } from '../engagement';
import { FinanceModule } from '../finance';
import { PerformanceModule } from '../performance';
import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  ApprovalLogRepo,
  CustomerCreditRepo,
  DiscountApprovalRuleRepo,
  PaymentTermRepo,
  PriceListItemRepo,
  PriceListRepo,
  ProductRepo,
  QuotationCommentRepo,
  QuotationLineRepo,
  QuotationLinkRepo,
  QuotationRepo,
  SalesOrderLineRepo,
  SalesOrderRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { AppSettingModule } from '../app-setting';
import { ActionLogModule } from '../action-log';
import { NotificationModule } from '../notification';
import { NumberSeriesModule } from '../number-series';
import { PromotionModule } from '../promotion';
import { WmsModule } from '../wms';
import { CustomerCreditService } from './services/customer-credit.service';
import { PriceListService } from './services/price-list.service';
import { QuotationService } from './services/quotation.service';
import {
  ApprovalRuleService,
  PaymentTermService,
  ProductService,
} from './services/sales-catalog.services';
import { QuoteLinkService } from './services/quote-link.service';
import { SalesLogService } from './services/sales-log.service';
import { SalesOrderService } from './services/sales-order.service';

const services = [
  SalesLogService,
  ProductService,
  PaymentTermService,
  ApprovalRuleService,
  PriceListService,
  CustomerCreditService,
  QuotationService,
  QuoteLinkService,
  SalesOrderService,
];

/** CRM-05: hàng hóa, bảng giá, hạn mức nợ, báo giá, đơn hàng. */
@ChildModule({
  providers: services,
  imports: [
    FinanceModule,
    EngagementModule,
    PerformanceModule,
    TypeOrmExModule.forCustomRepository([
      ProductRepo,
      PaymentTermRepo,
      DiscountApprovalRuleRepo,
      PriceListRepo,
      PriceListItemRepo,
      CustomerCreditRepo,
      QuotationRepo,
      QuotationLineRepo,
      QuotationLinkRepo,
      QuotationCommentRepo,
      SalesOrderRepo,
      SalesOrderLineRepo,
      ApprovalLogRepo,
    ]),
    ActionLogModule,
    AppSettingModule,
    NumberSeriesModule,
    NotificationModule,
    WmsModule,
    PromotionModule,
  ],
  exports: services,
})
export class SalesModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
