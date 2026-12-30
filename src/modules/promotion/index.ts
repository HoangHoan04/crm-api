import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { PromotionCodeRepo, PromotionRepo, PromotionUseRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { PromotionService } from './promotion.service';

/** K-04: khuyến mại và mã giảm giá, dùng chung cho đơn hàng và quầy. */
@ChildModule({
  providers: [PromotionService],
  imports: [
    TypeOrmExModule.forCustomRepository([PromotionRepo, PromotionCodeRepo, PromotionUseRepo]),
    ActionLogModule,
  ],
  exports: [PromotionService],
})
export class PromotionModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
