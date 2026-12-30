import { ChildModule } from '~/common/core/decorator';
import { LeadRepo, UserRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { AuthModule } from '../auth';
import { CoreLinkModule } from '../core-link';
import { PrivacyModule } from '../privacy';
import { CoreApiController } from './core-api.controller';
import { CoreAuthController } from './core-auth.controller';
import { CoreCallGuard } from './core.guard';
import { CoreAccountService } from './services/core-account.service';
import { CorePrivacyService } from './services/core-privacy.service';

/** Nối CRM với Core Platform. Chưa cấu hình CORE_* thì mọi đường dẫn ở đây đóng. */
@ChildModule({
  controllers: [CoreAuthController, CoreApiController],
  providers: [CoreAccountService, CorePrivacyService, CoreCallGuard],
  imports: [
    TypeOrmExModule.forCustomRepository([UserRepo, LeadRepo]),
    ActionLogModule,
    AuthModule,
    CoreLinkModule,
    PrivacyModule,
  ],
})
export class CoreModule {}
