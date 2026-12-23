import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { NumberSeriesRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { NumberSeriesService } from './number-series.service';

@ChildModule({
  providers: [NumberSeriesService],
  imports: [TypeOrmExModule.forCustomRepository([NumberSeriesRepo])],
  exports: [NumberSeriesService],
})
export class NumberSeriesModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
