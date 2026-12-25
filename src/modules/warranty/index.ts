import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { WarrantyClaimRepo, WarrantyRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { NumberSeriesModule } from '../number-series';
import { WarrantyService } from './warranty.service';

/** NV-09. Bảo hành và sửa chữa. */
@ChildModule({
  providers: [WarrantyService],
  imports: [
    TypeOrmExModule.forCustomRepository([WarrantyRepo, WarrantyClaimRepo]),
    NumberSeriesModule,
  ],
  exports: [WarrantyService],
})
export class WarrantyModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
