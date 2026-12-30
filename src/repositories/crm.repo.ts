import {
  ContractEntity,
  InvoiceEntity,
  InvoiceLineEntity,
  PaymentEntity,
  PaymentAllocationEntity,
  SalesReturnEntity,
  SalesReturnLineEntity,
  CollectionNoteEntity,
  SalesTeamEntity,
  SalesTeamMemberEntity,
  SalesTargetEntity,
  CommissionPolicyEntity,
  OrderCommissionSplitEntity,
  CommissionPeriodEntity,
  CommissionEntryEntity,
  ForecastSnapshotEntity,
  ActivityEntity,
  RouteEntity,
  RouteStopEntity,
  VisitEntity,
  UploadedFileEntity,
  RfmRunEntity,
  CustomerRfmEntity,
  LoyaltyProgramEntity,
  LoyaltyLedgerEntity,
  PosProfileEntity,
  PosShiftEntity,
  PosShiftPaymentEntity,
  PosCashMoveEntity,
  PosSaleEntity,
  PosSaleLineEntity,
  MarketplaceShopEntity,
  MarketplaceConnectionEntity,
  BankTransactionEntity,
  InboxEventEntity,
  OutboxEventEntity,
  MarketplaceItemMapEntity,
  MarketplaceOrderEntity,
  MarketplaceOrderLineEntity,
  MarketplaceSettlementEntity,
  MarketplaceSettlementLineEntity,
  DistributorProfileEntity,
  DistributorOutletEntity,
  DistributorOrderEntity,
  DistributorOrderLineEntity,
  DistributorStockMoveEntity,
  ConsentEntity,
  ConsentEventEntity,
  DoNotContactEntity,
  SendingRuleEntity,
  CampaignEntity,
  CampaignMemberEntity,
  MessageLogEntity,
  DataSubjectRequestEntity,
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
  QuotationLinkEntity,
  QuotationCommentEntity,
  SalesOrderEntity,
  SalesOrderLineEntity,
  BusinessCalendarEntity,
  BusinessHolidayEntity,
  SlaPolicyEntity,
  TicketEntity,
  TicketPauseEntity,
  TicketCommentEntity,
  UserDeviceEntity,
  WebPushSubscriptionEntity,
  PromotionCodeEntity,
  PromotionEntity,
  PromotionUseEntity,
  RecurringOrderEntity,
  RecurringOrderRunEntity,
  PurchaseForecastEntity,
  CalendarAccountEntity,
  CalendarEventEntity,
  KbArticleEntity,
  NpsSurveyEntity,
  NpsInviteEntity,
  MembershipTierEntity,
  CustomerTierLogEntity,
  InboxChannelEntity,
  InboxConversationEntity,
  InboxMessageEntity,
  ChannelEventEntity,
  NotificationEntity,
  CallCenterSettingEntity,
  CallAgentEntity,
  CallEntity,
  CallRecordingLogEntity,
  CallScoreEntity,
  CallListEntity,
  CallListItemEntity,
  AutomationScenarioEntity,
  AutomationVersionEntity,
  AutomationEnrollmentEntity,
  AutomationStepLogEntity,
  AbTestEntity,
  AttributionSettingEntity,
  WebFormEntity,
  LeadAssignmentRuleEntity,
  LeadScoringRuleEntity,
  CustomerMergeRequestEntity,
  WarrantyEntity,
  WarrantyClaimEntity,
  DistributorBonusSchemeEntity,
  DistributorBonusEntity,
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

@CustomRepository(ConsentEntity)
export class ConsentRepo extends PrimaryRepo<ConsentEntity> {}

@CustomRepository(ConsentEventEntity)
export class ConsentEventRepo extends PrimaryRepo<ConsentEventEntity> {}

@CustomRepository(DoNotContactEntity)
export class DoNotContactRepo extends PrimaryRepo<DoNotContactEntity> {}

@CustomRepository(SendingRuleEntity)
export class SendingRuleRepo extends PrimaryRepo<SendingRuleEntity> {}

@CustomRepository(CampaignEntity)
export class CampaignRepo extends PrimaryRepo<CampaignEntity> {}

@CustomRepository(CampaignMemberEntity)
export class CampaignMemberRepo extends PrimaryRepo<CampaignMemberEntity> {}

@CustomRepository(MessageLogEntity)
export class MessageLogRepo extends PrimaryRepo<MessageLogEntity> {}

@CustomRepository(DataSubjectRequestEntity)
export class DataSubjectRequestRepo extends PrimaryRepo<DataSubjectRequestEntity> {}

@CustomRepository(PosProfileEntity)
export class PosProfileRepo extends PrimaryRepo<PosProfileEntity> {}

@CustomRepository(PosShiftEntity)
export class PosShiftRepo extends PrimaryRepo<PosShiftEntity> {}

@CustomRepository(PosShiftPaymentEntity)
export class PosShiftPaymentRepo extends PrimaryRepo<PosShiftPaymentEntity> {}

@CustomRepository(PosCashMoveEntity)
export class PosCashMoveRepo extends PrimaryRepo<PosCashMoveEntity> {}

@CustomRepository(PosSaleEntity)
export class PosSaleRepo extends PrimaryRepo<PosSaleEntity> {}

@CustomRepository(PosSaleLineEntity)
export class PosSaleLineRepo extends PrimaryRepo<PosSaleLineEntity> {}

@CustomRepository(MarketplaceShopEntity)
export class MarketplaceShopRepo extends PrimaryRepo<MarketplaceShopEntity> {}

@CustomRepository(MarketplaceItemMapEntity)
export class MarketplaceItemMapRepo extends PrimaryRepo<MarketplaceItemMapEntity> {}

@CustomRepository(MarketplaceOrderEntity)
export class MarketplaceOrderRepo extends PrimaryRepo<MarketplaceOrderEntity> {}

@CustomRepository(MarketplaceOrderLineEntity)
export class MarketplaceOrderLineRepo extends PrimaryRepo<MarketplaceOrderLineEntity> {}

@CustomRepository(MarketplaceSettlementEntity)
export class MarketplaceSettlementRepo extends PrimaryRepo<MarketplaceSettlementEntity> {}

@CustomRepository(MarketplaceSettlementLineEntity)
export class MarketplaceSettlementLineRepo extends PrimaryRepo<MarketplaceSettlementLineEntity> {}

@CustomRepository(DistributorProfileEntity)
export class DistributorProfileRepo extends PrimaryRepo<DistributorProfileEntity> {}

@CustomRepository(DistributorOutletEntity)
export class DistributorOutletRepo extends PrimaryRepo<DistributorOutletEntity> {}

@CustomRepository(DistributorOrderEntity)
export class DistributorOrderRepo extends PrimaryRepo<DistributorOrderEntity> {}

@CustomRepository(DistributorOrderLineEntity)
export class DistributorOrderLineRepo extends PrimaryRepo<DistributorOrderLineEntity> {}

@CustomRepository(DistributorStockMoveEntity)
export class DistributorStockMoveRepo extends PrimaryRepo<DistributorStockMoveEntity> {}

@CustomRepository(ContractEntity)
export class ContractRepo extends PrimaryRepo<ContractEntity> {}

@CustomRepository(InvoiceEntity)
export class InvoiceRepo extends PrimaryRepo<InvoiceEntity> {}

@CustomRepository(InvoiceLineEntity)
export class InvoiceLineRepo extends PrimaryRepo<InvoiceLineEntity> {}

@CustomRepository(PaymentEntity)
export class PaymentRepo extends PrimaryRepo<PaymentEntity> {}

@CustomRepository(PaymentAllocationEntity)
export class PaymentAllocationRepo extends PrimaryRepo<PaymentAllocationEntity> {}

@CustomRepository(SalesReturnEntity)
export class SalesReturnRepo extends PrimaryRepo<SalesReturnEntity> {}

@CustomRepository(SalesReturnLineEntity)
export class SalesReturnLineRepo extends PrimaryRepo<SalesReturnLineEntity> {}

@CustomRepository(CollectionNoteEntity)
export class CollectionNoteRepo extends PrimaryRepo<CollectionNoteEntity> {}

@CustomRepository(SalesTeamEntity)
export class SalesTeamRepo extends PrimaryRepo<SalesTeamEntity> {}

@CustomRepository(SalesTeamMemberEntity)
export class SalesTeamMemberRepo extends PrimaryRepo<SalesTeamMemberEntity> {}

@CustomRepository(SalesTargetEntity)
export class SalesTargetRepo extends PrimaryRepo<SalesTargetEntity> {}

@CustomRepository(CommissionPolicyEntity)
export class CommissionPolicyRepo extends PrimaryRepo<CommissionPolicyEntity> {}

@CustomRepository(OrderCommissionSplitEntity)
export class OrderCommissionSplitRepo extends PrimaryRepo<OrderCommissionSplitEntity> {}

@CustomRepository(CommissionPeriodEntity)
export class CommissionPeriodRepo extends PrimaryRepo<CommissionPeriodEntity> {}

@CustomRepository(CommissionEntryEntity)
export class CommissionEntryRepo extends PrimaryRepo<CommissionEntryEntity> {}

@CustomRepository(ForecastSnapshotEntity)
export class ForecastSnapshotRepo extends PrimaryRepo<ForecastSnapshotEntity> {}

@CustomRepository(ActivityEntity)
export class ActivityRepo extends PrimaryRepo<ActivityEntity> {}

@CustomRepository(RouteEntity)
export class RouteRepo extends PrimaryRepo<RouteEntity> {}

@CustomRepository(RouteStopEntity)
export class RouteStopRepo extends PrimaryRepo<RouteStopEntity> {}

@CustomRepository(VisitEntity)
export class VisitRepo extends PrimaryRepo<VisitEntity> {}

@CustomRepository(UploadedFileEntity)
export class UploadedFileRepo extends PrimaryRepo<UploadedFileEntity> {}

@CustomRepository(RfmRunEntity)
export class RfmRunRepo extends PrimaryRepo<RfmRunEntity> {}

@CustomRepository(CustomerRfmEntity)
export class CustomerRfmRepo extends PrimaryRepo<CustomerRfmEntity> {}

@CustomRepository(LoyaltyProgramEntity)
export class LoyaltyProgramRepo extends PrimaryRepo<LoyaltyProgramEntity> {}

@CustomRepository(LoyaltyLedgerEntity)
export class LoyaltyLedgerRepo extends PrimaryRepo<LoyaltyLedgerEntity> {}

@CustomRepository(UserDeviceEntity)
export class UserDeviceRepo extends PrimaryRepo<UserDeviceEntity> {}

@CustomRepository(NotificationEntity)
export class NotificationRepo extends PrimaryRepo<NotificationEntity> {}

@CustomRepository(CallCenterSettingEntity)
export class CallCenterSettingRepo extends PrimaryRepo<CallCenterSettingEntity> {}

@CustomRepository(CallAgentEntity)
export class CallAgentRepo extends PrimaryRepo<CallAgentEntity> {}

@CustomRepository(CallEntity)
export class CallRepo extends PrimaryRepo<CallEntity> {}

@CustomRepository(CallRecordingLogEntity)
export class CallRecordingLogRepo extends PrimaryRepo<CallRecordingLogEntity> {}

@CustomRepository(CallListEntity)
export class CallListRepo extends PrimaryRepo<CallListEntity> {}

@CustomRepository(CallListItemEntity)
export class CallListItemRepo extends PrimaryRepo<CallListItemEntity> {}

@CustomRepository(AutomationScenarioEntity)
export class AutomationScenarioRepo extends PrimaryRepo<AutomationScenarioEntity> {}

@CustomRepository(AutomationVersionEntity)
export class AutomationVersionRepo extends PrimaryRepo<AutomationVersionEntity> {}

@CustomRepository(AutomationEnrollmentEntity)
export class AutomationEnrollmentRepo extends PrimaryRepo<AutomationEnrollmentEntity> {}

@CustomRepository(AutomationStepLogEntity)
export class AutomationStepLogRepo extends PrimaryRepo<AutomationStepLogEntity> {}

@CustomRepository(AbTestEntity)
export class AbTestRepo extends PrimaryRepo<AbTestEntity> {}

@CustomRepository(AttributionSettingEntity)
export class AttributionSettingRepo extends PrimaryRepo<AttributionSettingEntity> {}

@CustomRepository(WebFormEntity)
export class WebFormRepo extends PrimaryRepo<WebFormEntity> {}

@CustomRepository(LeadAssignmentRuleEntity)
export class LeadAssignmentRuleRepo extends PrimaryRepo<LeadAssignmentRuleEntity> {}

@CustomRepository(LeadScoringRuleEntity)
export class LeadScoringRuleRepo extends PrimaryRepo<LeadScoringRuleEntity> {}

@CustomRepository(CustomerMergeRequestEntity)
export class CustomerMergeRequestRepo extends PrimaryRepo<CustomerMergeRequestEntity> {}

@CustomRepository(WarrantyEntity)
export class WarrantyRepo extends PrimaryRepo<WarrantyEntity> {}

@CustomRepository(WarrantyClaimEntity)
export class WarrantyClaimRepo extends PrimaryRepo<WarrantyClaimEntity> {}

@CustomRepository(DistributorBonusSchemeEntity)
export class DistributorBonusSchemeRepo extends PrimaryRepo<DistributorBonusSchemeEntity> {}

@CustomRepository(DistributorBonusEntity)
export class DistributorBonusRepo extends PrimaryRepo<DistributorBonusEntity> {}

@CustomRepository(MarketplaceConnectionEntity)
export class MarketplaceConnectionRepo extends PrimaryRepo<MarketplaceConnectionEntity> {}

@CustomRepository(BankTransactionEntity)
export class BankTransactionRepo extends PrimaryRepo<BankTransactionEntity> {}

@CustomRepository(OutboxEventEntity)
export class OutboxEventRepo extends PrimaryRepo<OutboxEventEntity> {}

@CustomRepository(InboxEventEntity)
export class InboxEventRepo extends PrimaryRepo<InboxEventEntity> {}

@CustomRepository(WebPushSubscriptionEntity)
export class WebPushSubscriptionRepo extends PrimaryRepo<WebPushSubscriptionEntity> {}

@CustomRepository(PromotionEntity)
export class PromotionRepo extends PrimaryRepo<PromotionEntity> {}

@CustomRepository(PromotionCodeEntity)
export class PromotionCodeRepo extends PrimaryRepo<PromotionCodeEntity> {}

@CustomRepository(PromotionUseEntity)
export class PromotionUseRepo extends PrimaryRepo<PromotionUseEntity> {}

@CustomRepository(InboxChannelEntity)
export class InboxChannelRepo extends PrimaryRepo<InboxChannelEntity> {}

@CustomRepository(InboxConversationEntity)
export class InboxConversationRepo extends PrimaryRepo<InboxConversationEntity> {}

@CustomRepository(InboxMessageEntity)
export class InboxMessageRepo extends PrimaryRepo<InboxMessageEntity> {}

@CustomRepository(ChannelEventEntity)
export class ChannelEventRepo extends PrimaryRepo<ChannelEventEntity> {}

@CustomRepository(QuotationLinkEntity)
export class QuotationLinkRepo extends PrimaryRepo<QuotationLinkEntity> {}

@CustomRepository(QuotationCommentEntity)
export class QuotationCommentRepo extends PrimaryRepo<QuotationCommentEntity> {}

@CustomRepository(KbArticleEntity)
export class KbArticleRepo extends PrimaryRepo<KbArticleEntity> {}

@CustomRepository(NpsSurveyEntity)
export class NpsSurveyRepo extends PrimaryRepo<NpsSurveyEntity> {}

@CustomRepository(NpsInviteEntity)
export class NpsInviteRepo extends PrimaryRepo<NpsInviteEntity> {}

@CustomRepository(MembershipTierEntity)
export class MembershipTierRepo extends PrimaryRepo<MembershipTierEntity> {}

@CustomRepository(CustomerTierLogEntity)
export class CustomerTierLogRepo extends PrimaryRepo<CustomerTierLogEntity> {}

@CustomRepository(CalendarAccountEntity)
export class CalendarAccountRepo extends PrimaryRepo<CalendarAccountEntity> {}

@CustomRepository(CalendarEventEntity)
export class CalendarEventRepo extends PrimaryRepo<CalendarEventEntity> {}

@CustomRepository(RecurringOrderEntity)
export class RecurringOrderRepo extends PrimaryRepo<RecurringOrderEntity> {}

@CustomRepository(RecurringOrderRunEntity)
export class RecurringOrderRunRepo extends PrimaryRepo<RecurringOrderRunEntity> {}

@CustomRepository(PurchaseForecastEntity)
export class PurchaseForecastRepo extends PrimaryRepo<PurchaseForecastEntity> {}

@CustomRepository(CallScoreEntity)
export class CallScoreRepo extends PrimaryRepo<CallScoreEntity> {}
