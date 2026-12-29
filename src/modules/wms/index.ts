import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { OutboxEventRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { WmsLinkService } from './services/wms-link.service';

/** Gửi sự kiện sang Kho vận và đọc tồn bán được. Các phân hệ khác dùng, nên không phụ thuộc phân hệ nào. */
@ChildModule({
  providers: [WmsLinkService],
  imports: [TypeOrmExModule.forCustomRepository([OutboxEventRepo])],
  exports: [WmsLinkService],
})
export class WmsModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
