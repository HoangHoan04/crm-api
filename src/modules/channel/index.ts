import { EngagementModule } from '../engagement';
import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  CustomerRepo,
  DistributorOrderLineRepo,
  DistributorOrderRepo,
  DistributorOutletRepo,
  DistributorProfileRepo,
  DistributorStockMoveRepo,
  MarketplaceItemMapRepo,
  MarketplaceOrderLineRepo,
  MarketplaceOrderRepo,
  MarketplaceSettlementLineRepo,
  MarketplaceSettlementRepo,
  MarketplaceShopRepo,
  PosCashMoveRepo,
  PosProfileRepo,
  PosSaleLineRepo,
  PosSaleRepo,
  PosShiftPaymentRepo,
  PosShiftRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { CustomerModule } from '../customer';
import { NumberSeriesModule } from '../number-series';
import { SalesModule } from '../sales';
import { DistributorService } from './services/distributor.service';
import { MarketplaceService } from './services/marketplace.service';
import { PosProfileService, PosService } from './services/pos.service';

const services = [PosProfileService, PosService, MarketplaceService, DistributorService];

/** CRM-08: kênh bán — bán tại quầy, sàn thương mại điện tử, nhà phân phối. */
@ChildModule({
  providers: services,
  imports: [
    TypeOrmExModule.forCustomRepository([
      PosProfileRepo,
      PosShiftRepo,
      PosShiftPaymentRepo,
      PosCashMoveRepo,
      PosSaleRepo,
      PosSaleLineRepo,
      MarketplaceShopRepo,
      MarketplaceItemMapRepo,
      MarketplaceOrderRepo,
      MarketplaceOrderLineRepo,
      MarketplaceSettlementRepo,
      MarketplaceSettlementLineRepo,
      DistributorProfileRepo,
      DistributorOutletRepo,
      DistributorOrderRepo,
      DistributorOrderLineRepo,
      DistributorStockMoveRepo,
      CustomerRepo,
    ]),
    ActionLogModule,
    NumberSeriesModule,
    CustomerModule,
    SalesModule,
    EngagementModule,
  ],
  exports: services,
})
export class ChannelModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
