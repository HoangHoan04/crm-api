import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  AppSettingRepo,
  BankTransactionRepo,
  CollectionNoteRepo,
  ContractRepo,
  InvoiceLineRepo,
  InvoiceRepo,
  PaymentAllocationRepo,
  PaymentRepo,
  QuotationRepo,
  SalesOrderLineRepo,
  SalesOrderRepo,
  SalesReturnLineRepo,
  SalesReturnRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { EngagementModule } from '../engagement';
import { NumberSeriesModule } from '../number-series';
import { PrivacyModule } from '../privacy';
import { WmsModule } from '../wms';
import { AccountingExportService } from './services/accounting-export.service';
import { BankService } from './services/bank.service';
import { ContractService } from './services/contract.service';
import { EInvoiceService } from './services/einvoice.service';
import { InvoiceService } from './services/invoice.service';
import { PaymentQrService } from './services/payment-qr.service';
import { PaymentService } from './services/payment.service';
import { SalesReturnService } from './services/sales-return.service';

const services = [
  ContractService,
  InvoiceService,
  PaymentService,
  PaymentQrService,
  SalesReturnService,
  EInvoiceService,
  BankService,
  AccountingExportService,
];

/** CRM-09: hợp đồng, hóa đơn, công nợ, thu tiền, trả hàng (NV-06, NV-07). */
@ChildModule({
  providers: services,
  imports: [
    TypeOrmExModule.forCustomRepository([
      AppSettingRepo,
      ContractRepo,
      BankTransactionRepo,
      InvoiceRepo,
      InvoiceLineRepo,
      PaymentRepo,
      PaymentAllocationRepo,
      SalesReturnRepo,
      SalesReturnLineRepo,
      CollectionNoteRepo,
      SalesOrderRepo,
      SalesOrderLineRepo,
      QuotationRepo,
    ]),
    ActionLogModule,
    NumberSeriesModule,
    EngagementModule,
    PrivacyModule,
    WmsModule,
  ],
  exports: services,
})
export class FinanceModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
