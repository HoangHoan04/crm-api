import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { EmployeeRepo, RoleRepo, UserRepo, UserRoleRepo } from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import { EmployeeService } from './employee.service';

@ChildModule({
  providers: [EmployeeService],
  controllers: [],
  imports: [
    TypeOrmExModule.forCustomRepository([EmployeeRepo, UserRepo, RoleRepo, UserRoleRepo]),
    ActionLogModule,
  ],
  exports: [EmployeeService],
})
export class EmployeeModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {}
}
