import { EngagementModule } from '../engagement';
import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  CustomerRepo,
  DistributorBonusRepo,
  DistributorBonusSchemeRepo,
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
  MarketplaceConnectionRepo,
  MarketplaceShopRepo,
  PosCashMoveRepo,
  PosProfileRepo,
  PosSaleLineRepo,
  PosSaleRepo,
  PosShiftPaymentRepo,
  PosShiftRepo,
  UserRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { CustomerModule } from '../customer';
import { NotificationModule } from '../notification';
import { NumberSeriesModule } from '../number-series';
import { SalesModule } from '../sales';
import { WmsModule } from '../wms';
import { DistributorService } from './services/distributor.service';
import { DistributorBonusService } from './services/distributor-bonus.service';
import { MarketplaceService } from './services/marketplace.service';
import { MarketplaceSyncService } from './services/marketplace-sync.service';
import { PortalService } from './services/portal.service';
import { PromotionModule } from '../promotion';
import { PosProfileService, PosService } from './services/pos.service';

const services = [
  PosProfileService,
  PosService,
  MarketplaceService,
  MarketplaceSyncService,
  DistributorService,
  DistributorBonusService,
  PortalService,
];

/** CRM-08: kênh bán — bán tại quầy, sàn thương mại điện tử, nhà phân phối. */
@ChildModule({
  providers: services,
  imports: [
    PromotionModule,
    TypeOrmExModule.forCustomRepository([
      PosProfileRepo,
      PosShiftRepo,
      PosShiftPaymentRepo,
      PosCashMoveRepo,
      PosSaleRepo,
      PosSaleLineRepo,
      MarketplaceShopRepo,
      MarketplaceConnectionRepo,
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
      DistributorBonusRepo,
      DistributorBonusSchemeRepo,
      UserRepo,
    ]),
    ActionLogModule,
    NumberSeriesModule,
    CustomerModule,
    SalesModule,
    EngagementModule,
    NotificationModule,
    WmsModule,
  ],
  exports: services,
})
export class ChannelModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
