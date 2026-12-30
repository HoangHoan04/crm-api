import { EngagementModule } from '../engagement';
import { ENGAGEMENT_CONTROLLERS } from '../engagement/controllers/admin-engagement.controllers';
import { FinanceModule } from '../finance';
import { FINANCE_CONTROLLERS } from '../finance/controllers/admin-finance.controllers';
import { PerformanceModule } from '../performance';
import { PERFORMANCE_CONTROLLERS } from '../performance/controllers/admin-performance.controllers';
import { ReportModule } from '../report';
import { REPORT_CONTROLLERS } from '../report/controllers/admin-report.controllers';
import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ChildModule } from '~/common/core/decorator';
import { PermissionModule } from '~/common/guards';
import { CoreExtModule } from '../core-ext';
import { CORE_EXT_CONTROLLERS } from '../core-ext/core-ext.controllers';
import { ActionLogModule } from '../action-log';
import { AdminActionLogController } from '../action-log/action-log.controller';
import { AppSettingModule } from '../app-setting';
import { AdminAppSettingController } from '../app-setting/controllers/admin-app-setting.controller';
import { AuthModule } from '../auth';
import { AdminAuthController } from '../auth/controllers/admin-auth.controller';
import { CacheCustomModule } from '../cache';
import { CacheController } from '../cache/cache.controller';
import { PREFIX_MODULE } from '../config-module';
import { EmailModule } from '../email';
import { EmployeeModule } from '../employee';
import { AdminEmployeeController } from '../employee/controllers/admin-employee.controller';
import { CatalogModule } from '../catalog';
import {
  AdminCustomerGroupController,
  AdminLeadSourceController,
  AdminReasonCodeController,
  AdminSalesStageController,
  AdminTerritoryController,
} from '../catalog/controllers/admin-catalog.controllers';
import { CustomerModule } from '../customer';
import {
  AdminCustomerController,
  AdminCustomerMergeController,
} from '../customer/controllers/admin-customer.controller';
import { LeadModule } from '../lead';
import { LEAD_CONTROLLERS } from '../lead/controllers/admin-lead.controller';
import { OpportunityModule } from '../opportunity';
import { AdminOpportunityController } from '../opportunity/controllers/admin-opportunity.controller';
import { NotificationModule } from '../notification';
import { AdminCompanyProfileController } from '../app-setting/controllers/admin-company-profile.controller';
import { AdminNotificationController } from '../notification/controllers/admin-notification.controller';
import { AutomationModule } from '../automation';
import { AUTOMATION_CONTROLLERS } from '../automation/controllers/admin-automation.controllers';
import { CallCenterModule } from '../call-center';
import { CALL_CONTROLLERS } from '../call-center/controllers/admin-call.controllers';
import { WarrantyModule } from '../warranty';
import { WARRANTY_CONTROLLERS } from '../warranty/controllers/admin-warranty.controllers';
import { WmsSyncModule } from '../wms-sync';
import { AdminWmsController } from '../wms-sync/wms.controllers';
import { RoleModule } from '../role';
import { AssistantModule } from '../assistant';
import { CustomerPortalModule } from '../customer-portal';
import { CUSTOMER_PORTAL_CONTROLLERS } from '../customer-portal/customer-portal.controllers';
import { ASSISTANT_CONTROLLERS } from '../assistant/assistant.controllers';
import { RecurringModule } from '../recurring';
import {
  AdminForecastController,
  AdminForecastSettingController,
  AdminRecurringOrderController,
} from '../recurring/recurring.controllers';
import { CalendarModule } from '../calendar';
import { AdminCalendarController } from '../calendar/calendar.controller';
import { KnowledgeModule } from '../knowledge';
import { AdminCannedAnswerController, AdminKnowledgeController } from '../knowledge/kb.controllers';
import { SurveyModule } from '../survey';
import { AdminNpsController } from '../survey/nps.controllers';
import { InboxModule } from '../inbox';
import { AdminChatChannelController, AdminInboxController } from '../inbox/admin-inbox.controller';
import { PromotionModule } from '../promotion';
import { AdminPromotionController } from '../promotion/admin-promotion.controller';
import { SalesModule } from '../sales';
import { SupportModule } from '../support';
import { PrivacyModule } from '../privacy';
import { ChannelModule } from '../channel';
import { CHANNEL_CONTROLLERS } from '../channel/controllers/admin-channel.controllers';
import { PRIVACY_CONTROLLERS } from '../privacy/controllers/admin-privacy.controllers';
import { SUPPORT_CONTROLLERS } from '../support/controllers/admin-support.controllers';
import { SALES_CONTROLLERS } from '../sales/controllers/admin-sales.controllers';
import { AdminRoleController } from '../role/controllers/admin-role.controller';

@ChildModule({
  prefix: PREFIX_MODULE.admin,
  controllers: [
    AdminAuthController,
    AdminEmployeeController,
    AdminActionLogController,
    CacheController,
    AdminRoleController,
    AdminAppSettingController,
    AdminCompanyProfileController,
    AdminLeadSourceController,
    AdminReasonCodeController,
    AdminCustomerGroupController,
    AdminTerritoryController,
    AdminSalesStageController,
    AdminCustomerController,
    ...LEAD_CONTROLLERS,
    AdminWmsController,
    ...WARRANTY_CONTROLLERS,
    ...CALL_CONTROLLERS,
    ...AUTOMATION_CONTROLLERS,
    AdminNotificationController,
    AdminCustomerMergeController,
    AdminOpportunityController,
    AdminPromotionController,
    AdminInboxController,
    AdminKnowledgeController,
    AdminCannedAnswerController,
    AdminNpsController,
    AdminRecurringOrderController,
    AdminForecastController,
    AdminForecastSettingController,
    AdminCalendarController,
    AdminChatChannelController,
    ...SALES_CONTROLLERS,
    ...SUPPORT_CONTROLLERS,
    ...PRIVACY_CONTROLLERS,
    ...CHANNEL_CONTROLLERS,
    ...FINANCE_CONTROLLERS,
    ...PERFORMANCE_CONTROLLERS,
    ...ENGAGEMENT_CONTROLLERS,
    ...REPORT_CONTROLLERS,
    ...CORE_EXT_CONTROLLERS,
    ...ASSISTANT_CONTROLLERS,
    ...CUSTOMER_PORTAL_CONTROLLERS,
  ],
  imports: [
    PermissionModule,
    AuthModule,
    EmployeeModule,
    ActionLogModule,
    EmailModule,
    CacheCustomModule,
    RoleModule,
    AppSettingModule,
    CatalogModule,
    CustomerModule,
    LeadModule,
    OpportunityModule,
    SalesModule,
    PromotionModule,
    InboxModule,
    KnowledgeModule,
    SurveyModule,
    CalendarModule,
    RecurringModule,
    SupportModule,
    NotificationModule,
    WarrantyModule,
    CallCenterModule,
    AutomationModule,
    PrivacyModule,
    ChannelModule,
    FinanceModule,
    PerformanceModule,
    EngagementModule,
    ReportModule,
    WmsSyncModule,
    CoreExtModule,
    AssistantModule,
    CustomerPortalModule,
  ],
  exports: [],
})
export class AdminModule implements NestModule {
  configure(_consumer: MiddlewareConsumer) {}
}
