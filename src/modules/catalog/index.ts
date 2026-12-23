import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import {
  CustomerGroupRepo,
  LeadSourceRepo,
  ReasonCodeRepo,
  SalesStageRepo,
  TerritoryRepo,
} from '~/repositories';
import { TypeOrmExModule } from '~/typeorm';
import { ActionLogModule } from '../action-log';
import {
  CustomerGroupService,
  LeadSourceService,
  ReasonCodeService,
  SalesStageService,
  TerritoryService,
} from './catalog.services';

const services = [
  LeadSourceService,
  ReasonCodeService,
  CustomerGroupService,
  TerritoryService,
  SalesStageService,
];

/** Danh mục dùng chung của CRM (NV-01, NV-02, NV-04). */
@ChildModule({
  providers: services,
  imports: [
    TypeOrmExModule.forCustomRepository([
      LeadSourceRepo,
      ReasonCodeRepo,
      CustomerGroupRepo,
      TerritoryRepo,
      SalesStageRepo,
    ]),
    ActionLogModule,
  ],
  exports: services,
})
export class CatalogModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
