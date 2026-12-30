import { ChildModule } from '~/common/core/decorator';
import { CustomerRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { CoreLinkModule } from '../core-link';
import { CustomFieldService } from './custom-field.service';
import { CoreDeclareService } from './declare.service';
import { PrintService } from './print.service';

/** Thứ CRM lấy từ Core: trường tùy chỉnh, mẫu in; và khai báo CRM với Core. */
@ChildModule({
  providers: [CustomFieldService, PrintService, CoreDeclareService],
  imports: [TypeOrmExModule.forCustomRepository([CustomerRepo]), CoreLinkModule],
  exports: [CustomFieldService, PrintService],
})
export class CoreExtModule {}
