import { ChildModule } from '~/common/core/decorator';
import { CoreClientService } from './core-client.service';

/** Gọi Core Platform. Không phụ thuộc phân hệ nào để phân hệ nào cũng dùng được. */
@ChildModule({ providers: [CoreClientService], exports: [CoreClientService] })
export class CoreLinkModule {}
