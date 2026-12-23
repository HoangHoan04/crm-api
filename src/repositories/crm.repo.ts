import {
  ContactEntity,
  CustomerEntity,
  CustomerGroupEntity,
  LeadEntity,
  LeadSourceEntity,
  OpportunityEntity,
  OpportunityStageLogEntity,
  ReasonCodeEntity,
  SalesStageEntity,
  TerritoryEntity,
} from '~/entities';
import { CustomRepository } from '~/typeorm';
import { PrimaryRepo } from './primary.repo';

@CustomRepository(LeadSourceEntity)
export class LeadSourceRepo extends PrimaryRepo<LeadSourceEntity> {}

@CustomRepository(ReasonCodeEntity)
export class ReasonCodeRepo extends PrimaryRepo<ReasonCodeEntity> {}

@CustomRepository(CustomerGroupEntity)
export class CustomerGroupRepo extends PrimaryRepo<CustomerGroupEntity> {}

@CustomRepository(TerritoryEntity)
export class TerritoryRepo extends PrimaryRepo<TerritoryEntity> {}

@CustomRepository(SalesStageEntity)
export class SalesStageRepo extends PrimaryRepo<SalesStageEntity> {}

@CustomRepository(CustomerEntity)
export class CustomerRepo extends PrimaryRepo<CustomerEntity> {}

@CustomRepository(ContactEntity)
export class ContactRepo extends PrimaryRepo<ContactEntity> {}

@CustomRepository(LeadEntity)
export class LeadRepo extends PrimaryRepo<LeadEntity> {}

@CustomRepository(OpportunityEntity)
export class OpportunityRepo extends PrimaryRepo<OpportunityEntity> {}

@CustomRepository(OpportunityStageLogEntity)
export class OpportunityStageLogRepo extends PrimaryRepo<OpportunityStageLogEntity> {}
