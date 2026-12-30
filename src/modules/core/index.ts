import { ChildModule } from '~/common/core/decorator';
import { LeadRepo, UserRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { AuthModule } from '../auth';
import { CoreLinkModule } from '../core-link';
import { CustomerModule } from '../customer';
import { FinanceModule } from '../finance';
import { PrivacyModule } from '../privacy';
import { ReportModule } from '../report';
import { SalesModule } from '../sales';
import { CoreApiController } from './core-api.controller';
import { CoreAuthController } from './core-auth.controller';
import { CoreCallGuard } from './core.guard';
import { CoreAccessService } from './services/core-access.service';
import { CoreAccountService } from './services/core-account.service';
import { CoreApprovalService } from './services/core-approval.service';
import { CoreInsightService } from './services/core-insight.service';
import { CorePrivacyService } from './services/core-privacy.service';

/** Nối CRM với Core Platform. Chưa cấu hình CORE_* thì mọi đường dẫn ở đây đóng. */
@ChildModule({
  controllers: [CoreAuthController, CoreApiController],
  providers: [
    CoreAccountService,
    CoreAccessService,
    CoreApprovalService,
    CoreInsightService,
    CorePrivacyService,
    CoreCallGuard,
  ],
  imports: [
    TypeOrmExModule.forCustomRepository([UserRepo, LeadRepo]),
    ActionLogModule,
    AuthModule,
    CoreLinkModule,
    PrivacyModule,
    CustomerModule,
    FinanceModule,
    ReportModule,
    SalesModule,
  ],
})
export class CoreModule {}
