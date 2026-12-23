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
  CustomerCreditEntity,
  DiscountApprovalRuleEntity,
  PaymentTermEntity,
  PriceListEntity,
  PriceListItemEntity,
  ProductEntity,
  QuotationEntity,
  QuotationLineEntity,
  SalesOrderEntity,
  SalesOrderLineEntity,
  BusinessCalendarEntity,
  BusinessHolidayEntity,
  SlaPolicyEntity,
  TicketEntity,
  TicketPauseEntity,
  TicketCommentEntity,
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

@CustomRepository(CustomerCreditEntity)
export class CustomerCreditRepo extends PrimaryRepo<CustomerCreditEntity> {}

@CustomRepository(DiscountApprovalRuleEntity)
export class DiscountApprovalRuleRepo extends PrimaryRepo<DiscountApprovalRuleEntity> {}

@CustomRepository(PaymentTermEntity)
export class PaymentTermRepo extends PrimaryRepo<PaymentTermEntity> {}

@CustomRepository(PriceListEntity)
export class PriceListRepo extends PrimaryRepo<PriceListEntity> {}

@CustomRepository(PriceListItemEntity)
export class PriceListItemRepo extends PrimaryRepo<PriceListItemEntity> {}

@CustomRepository(ProductEntity)
export class ProductRepo extends PrimaryRepo<ProductEntity> {}

@CustomRepository(QuotationEntity)
export class QuotationRepo extends PrimaryRepo<QuotationEntity> {}

@CustomRepository(QuotationLineEntity)
export class QuotationLineRepo extends PrimaryRepo<QuotationLineEntity> {}

@CustomRepository(SalesOrderEntity)
export class SalesOrderRepo extends PrimaryRepo<SalesOrderEntity> {}

@CustomRepository(SalesOrderLineEntity)
export class SalesOrderLineRepo extends PrimaryRepo<SalesOrderLineEntity> {}

@CustomRepository(BusinessCalendarEntity)
export class BusinessCalendarRepo extends PrimaryRepo<BusinessCalendarEntity> {}

@CustomRepository(BusinessHolidayEntity)
export class BusinessHolidayRepo extends PrimaryRepo<BusinessHolidayEntity> {}

@CustomRepository(SlaPolicyEntity)
export class SlaPolicyRepo extends PrimaryRepo<SlaPolicyEntity> {}

@CustomRepository(TicketEntity)
export class TicketRepo extends PrimaryRepo<TicketEntity> {}

@CustomRepository(TicketPauseEntity)
export class TicketPauseRepo extends PrimaryRepo<TicketPauseEntity> {}

@CustomRepository(TicketCommentEntity)
export class TicketCommentRepo extends PrimaryRepo<TicketCommentEntity> {}
