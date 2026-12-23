import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  CommissionEntryRepo,
  CommissionPeriodRepo,
  CommissionPolicyRepo,
  OrderCommissionSplitRepo,
  SalesTargetRepo,
  SalesTeamMemberRepo,
  SalesTeamRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { CommissionService } from './services/commission.service';
import { TargetService } from './services/target.service';
import { TeamService } from './services/team.service';

const services = [TeamService, TargetService, CommissionService];

/** CRM-10: nhóm bán hàng, mục tiêu, hoa hồng (NV-11). */
@ChildModule({
  providers: services,
  imports: [
    TypeOrmExModule.forCustomRepository([
      SalesTeamRepo,
      SalesTeamMemberRepo,
      SalesTargetRepo,
      CommissionPolicyRepo,
      OrderCommissionSplitRepo,
      CommissionPeriodRepo,
      CommissionEntryRepo,
    ]),
  ],
  exports: services,
})
export class PerformanceModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
