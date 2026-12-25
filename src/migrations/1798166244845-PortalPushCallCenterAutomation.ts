import { MigrationInterface, QueryRunner } from 'typeorm';

export class PortalPushCallCenterAutomation1798166244845 implements MigrationInterface {
  name = 'PortalPushCallCenterAutomation1798166244845';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "call_center_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "answerThresholdSeconds" integer NOT NULL DEFAULT '20', "recordingRetentionDays" integer NOT NULL DEFAULT '180', "callbackWithinMinutes" integer NOT NULL DEFAULT '30', "recordingNotice" character varying(500) NOT NULL, CONSTRAINT "CHK_a98dc619b4ab704dd899c3f02c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_57a0f8518174640e06ffb7096cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_951c926ef2e60725b4df18c7f9" ON "call_center_settings"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "call_agents" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "employeeId" uuid NOT NULL, "extension" character varying(20) NOT NULL, "groupCode" character varying(50) NOT NULL DEFAULT 'CSKH', "presence" character varying(20) NOT NULL DEFAULT 'offline', CONSTRAINT "CHK_f8dc7b59623e5fb9eee39dbe91" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_1d6c8bced29d386f49da6e31273" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3e4d1e3a83e240499a7dbaa89c" ON "call_agents"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_call_agents_extension" ON "call_agents"  ("extension") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_call_agents_employee" ON "call_agents"  ("employeeId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "calls" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "direction" character varying(10) NOT NULL, "purpose" character varying(10) NOT NULL DEFAULT 'service', "providerCallId" character varying(100), "phone" character varying(30) NOT NULL, "phoneNormalized" character varying(20), "subjectType" character varying(20), "subjectId" uuid, "subjectName" character varying(255), "customerId" uuid, "matchCount" integer NOT NULL DEFAULT '0', "agentEmployeeId" uuid, "extension" character varying(20), "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "answeredAt" TIMESTAMP WITH TIME ZONE, "endedAt" TIMESTAMP WITH TIME ZONE, "holdSeconds" integer NOT NULL DEFAULT '0', "wrapSeconds" integer NOT NULL DEFAULT '0', "status" character varying(20) NOT NULL DEFAULT 'ringing', "outcome" character varying(20), "note" text, "resolvedFirstCall" boolean, "ticketId" uuid, "callbackActivityId" uuid, "callListItemId" uuid, "hasRecording" boolean NOT NULL DEFAULT false, "recordingUrl" character varying(1000), "recordingExpiresAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_28932ab01a813de195188289de" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_1a6523723195ced4156c16de4a" CHECK ("status" IN ('ringing','in_progress','completed','missed','no_answer','failed')), CONSTRAINT "CHK_e6aa660e0807889b5583ac6446" CHECK ("purpose" IN ('sales','service')), CONSTRAINT "CHK_32a8361031d4cf1a5dfa57478a" CHECK ("direction" IN ('inbound','outbound')), CONSTRAINT "PK_d9171d91f8dd1a649659f1b6a20" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_65a7b3a1500b4f571df3850c9a" ON "calls"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_calls_agent" ON "calls"  ("agentEmployeeId", "startedAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_calls_customer" ON "calls"  ("customerId", "startedAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_calls_phone" ON "calls"  ("phoneNormalized", "startedAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_calls_provider" ON "calls"  ("providerCallId") WHERE "isDeleted" = false AND "providerCallId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "call_recording_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "callId" uuid NOT NULL, "listenerName" character varying(255) NOT NULL, "reason" character varying(500), CONSTRAINT "CHK_684682275bdc37475cc50b88a6" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_027b5708be69e1a9843bc939b7c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2a9f97ef06386515a25d00713c" ON "call_recording_logs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_call_recording_logs_call" ON "call_recording_logs"  ("callId", "createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "call_lists" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "purpose" character varying(10) NOT NULL DEFAULT 'sales', "script" text, "status" character varying(20) NOT NULL DEFAULT 'open', "campaignId" uuid, CONSTRAINT "CHK_e6d5da1a0e5de679f8725538c7" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_216fde924ee398cd469a8373393" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_98c278493e3ee2a4d893841fd3" ON "call_lists"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_call_lists_code" ON "call_lists"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "call_list_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "callListId" uuid NOT NULL, "subjectType" character varying(20) NOT NULL, "subjectId" uuid NOT NULL, "displayName" character varying(255) NOT NULL, "phone" character varying(20) NOT NULL, "assigneeEmployeeId" uuid, "status" character varying(20) NOT NULL DEFAULT 'pending', "blockReason" character varying(30), "attempts" integer NOT NULL DEFAULT '0', "lastOutcome" character varying(20), "nextAttemptAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_44ec28cce383a2132b2a2c939a" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_a9820d60947ea6793e9fa19ab49" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_04708b496b12143124acfaa442" ON "call_list_items"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_call_list_items_assignee" ON "call_list_items"  ("assigneeEmployeeId", "status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_call_list_items" ON "call_list_items"  ("callListId", "subjectType", "subjectId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "automation_scenarios" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(1000), "status" character varying(20) NOT NULL DEFAULT 'draft', "activeVersionId" uuid, "activatedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_a60d2c0f9e715a24b9a44c2b7a" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_ff3824910a2930ac9adfacddeed" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dab7b6665940ab0cd4f2666c40" ON "automation_scenarios"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_automation_scenarios_code" ON "automation_scenarios"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "automation_versions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "scenarioId" uuid NOT NULL, "versionNo" integer NOT NULL, "trigger" jsonb NOT NULL, "conditions" jsonb NOT NULL DEFAULT '[]', "exitConditions" jsonb NOT NULL DEFAULT '[]', "steps" jsonb NOT NULL DEFAULT '[]', "publishedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_4e67a0a832689ff07137f3cded" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_fa1aa22126ed3f167f655bc8e81" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2d1eef5c5a1ce804877ed79efd" ON "automation_versions"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_automation_versions" ON "automation_versions"  ("scenarioId", "versionNo") `,
    );
    await queryRunner.query(
      `CREATE TABLE "automation_enrollments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "scenarioId" uuid NOT NULL, "versionId" uuid NOT NULL, "subjectType" character varying(20) NOT NULL, "subjectId" uuid NOT NULL, "displayName" character varying(255) NOT NULL, "triggerRef" character varying(100) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'running', "exitReason" character varying(50), "stepIndex" integer NOT NULL DEFAULT '0', "enrolledAt" TIMESTAMP WITH TIME ZONE NOT NULL, "nextRunAt" TIMESTAMP WITH TIME ZONE, "finishedAt" TIMESTAMP WITH TIME ZONE, "lastMessageId" uuid, CONSTRAINT "CHK_4a6f2c489eff70451088ed1751" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_82cdbaa10988647df54f583317" CHECK ("status" IN ('running','completed','exited')), CONSTRAINT "PK_b6f6b2f8d7e3a4f7ac36ffb6957" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6f1b7a9a2b837c419017ca3c53" ON "automation_enrollments"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_automation_enrollments_ref" ON "automation_enrollments"  ("scenarioId", "triggerRef") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_automation_enrollments_next" ON "automation_enrollments"  ("status", "nextRunAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_automation_enrollments_running" ON "automation_enrollments"  ("scenarioId", "subjectType", "subjectId") WHERE "isDeleted" = false AND "status" = 'running'`,
    );
    await queryRunner.query(
      `CREATE TABLE "automation_step_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "enrollmentId" uuid NOT NULL, "stepIndex" integer NOT NULL, "action" character varying(20) NOT NULL, "result" character varying(20) NOT NULL, "detail" character varying(500), CONSTRAINT "CHK_c9f739f63f9f4087e48af5dd6d" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_f03f69fa8556185d4777beccc36" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c48f05a986b9018400b5d949e3" ON "automation_step_logs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_automation_step_logs" ON "automation_step_logs"  ("enrollmentId", "createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ab_tests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "name" character varying(255) NOT NULL, "metric" character varying(20) NOT NULL, "sampleSize" integer NOT NULL, "subjectA" character varying(255), "bodyA" text NOT NULL, "subjectB" character varying(255), "bodyB" text NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'running', "winner" character varying(10), "result" jsonb, "concludedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_61ef4ae3301422c6e1e9961d95" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_897aac79b4b31d3d500c15a6810" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e77109621eab7e859644cd33b6" ON "ab_tests"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "attribution_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "year" integer NOT NULL, "model" character varying(10) NOT NULL, "chosenByName" character varying(255) NOT NULL, CONSTRAINT "CHK_d390f0af6fec0a1143f836ce8b" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_879b1b3574de8a1ac3d09acee66" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9c26fcb33fdbf86a7d246f460f" ON "attribution_settings"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_attribution_settings_year" ON "attribution_settings"  ("year") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "web_forms" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "formKey" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "leadSourceId" uuid NOT NULL, "campaignId" uuid, "consentText" text, "consentChannels" character varying array NOT NULL DEFAULT '{}', "submissionCount" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_3ab0116bf16759ae048154efc7" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_34275afb2fc590669f4fdc978eb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7beaa480a0d3a0f601b9fc2c74" ON "web_forms"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_web_forms_key" ON "web_forms"  ("formKey") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "lead_assignment_rules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "name" character varying(255) NOT NULL, "priority" integer NOT NULL DEFAULT '100', "leadSourceId" uuid, "territoryId" uuid, "productId" uuid, "method" character varying(20) NOT NULL DEFAULT 'round_robin', "employeeIds" uuid array NOT NULL, "lastEmployeeId" uuid, CONSTRAINT "CHK_29a7d07cc5de5a0390237cd9ae" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_2e7a328bfb4198aad34c894555f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5ef34b43ddf84a71574bf26b08" ON "lead_assignment_rules"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lead_scoring_rules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "signal" character varying(40) NOT NULL, "name" character varying(255) NOT NULL, "points" integer NOT NULL, CONSTRAINT "CHK_816c9f953ad8997d57ef85093d" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_31a1879d06d7521335a180cadda" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ab7a733f7859bd5dfa4b9412d5" ON "lead_scoring_rules"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_lead_scoring_rules_signal" ON "lead_scoring_rules"  ("signal") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_merge_requests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "targetCustomerId" uuid NOT NULL, "sourceCustomerId" uuid NOT NULL, "reason" character varying(500) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'pending', "requestedByName" character varying(255) NOT NULL, "decidedByName" character varying(255), "decidedAt" TIMESTAMP WITH TIME ZONE, "decisionNote" character varying(500), "snapshot" jsonb, "moved" jsonb, CONSTRAINT "CHK_dce96cc69cc888d996d800cad3" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_58d5163bfdd2ec0714180ad5fca" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0c43a0708e35d4243af6394f98" ON "customer_merge_requests"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_customer_merge_requests_status" ON "customer_merge_requests"  ("status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_devices" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "userId" uuid NOT NULL, "pushToken" character varying(255) NOT NULL, "platform" character varying(20), "deviceName" character varying(255), "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "CHK_701f8d19afcf97a7c680b694b7" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_c9e7e648903a9e537347aba4371" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_eae8d986f873f1b8bf72eed32c" ON "user_devices"  ("createdDate") `,
    );
    await queryRunner.query(`CREATE INDEX "ix_user_devices_user" ON "user_devices"  ("userId") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_user_devices_token" ON "user_devices"  ("pushToken") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "userId" uuid NOT NULL, "kind" character varying(20) NOT NULL, "title" character varying(255) NOT NULL, "body" character varying(1000), "refType" character varying(30), "refId" uuid, "readAt" TIMESTAMP WITH TIME ZONE, "pushStatus" character varying(20) NOT NULL DEFAULT 'pending', "pushAttempts" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_78c6950e8a01860feb2f50d869" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d3aa52a5a6ea86315c563d33b2" ON "notifications"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_notifications_push" ON "notifications"  ("pushStatus") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_notifications_user" ON "notifications"  ("userId", "createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "warranties" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "serialNo" character varying(100) NOT NULL, "productId" uuid NOT NULL, "customerId" uuid NOT NULL, "salesOrderId" uuid, "deliveredDate" date NOT NULL, "warrantyMonths" integer NOT NULL, "expiresAt" date NOT NULL, "note" character varying(500), CONSTRAINT "CHK_58f0741ba04a12c396247fc3c3" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_62c441630f8a6ddcc4bc1ab1bc5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3c7cc2ff11a17c23f3faddeacb" ON "warranties"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_warranties_customer" ON "warranties"  ("customerId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_warranties_serial" ON "warranties"  ("productId", "serialNo") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "warranty_claims" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "warrantyId" uuid NOT NULL, "ticketId" uuid, "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "inWarranty" boolean NOT NULL, "issue" text NOT NULL, "defectLocation" character varying(255), "status" character varying(20) NOT NULL DEFAULT 'received', "resolution" character varying(20), "repairFee" numeric(18,2), "replacementSerialNo" character varying(100), "workNote" text, "returnedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_dfd5bea40d36cf0db6d354fe54" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_48f7ca28fed9b49c746a942539" CHECK ("status" IN ('received','in_repair','ready','returned','rejected')), CONSTRAINT "PK_10984f957c4bc90ec2b9170214e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_06c385ca0b41e5fa030ffa51c4" ON "warranty_claims"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_warranty_claims_warranty" ON "warranty_claims"  ("warrantyId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_warranty_claims_code" ON "warranty_claims"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "distributor_bonus_schemes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "name" character varying(255) NOT NULL, "minSellOut" numeric(18,2) NOT NULL DEFAULT '0', "ratePercent" numeric(7,4) NOT NULL, "effectiveFrom" date NOT NULL, "effectiveTo" date, CONSTRAINT "CHK_35daa385bc747f01e671705b98" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_4b682f8b03a71899ce42f159d82" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c0a395c39f4fe9b3fa41917fb0" ON "distributor_bonus_schemes"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "distributor_bonuses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "distributorId" uuid NOT NULL, "period" character varying(7) NOT NULL, "schemeId" uuid NOT NULL, "verifiedSellOut" numeric(18,2) NOT NULL, "ratePercent" numeric(7,4) NOT NULL, "amount" numeric(18,2) NOT NULL, "approvedByName" character varying(255) NOT NULL, CONSTRAINT "CHK_c9a6cab762e990fee9dfb6af45" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_2cac801082b4698c983307ff862" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fbdf8a68b5a1376c296366737a" ON "distributor_bonuses"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_distributor_bonuses" ON "distributor_bonuses"  ("distributorId", "period") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "customerId" uuid`);
    await queryRunner.query(`ALTER TABLE "customers" ADD "mergedIntoId" uuid`);
    await queryRunner.query(`ALTER TABLE "products" ADD "warrantyMonths" integer`);
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" ADD "clientRef" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" ADD "verifiedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_orders" ADD "verifiedByName" character varying(255)`,
    );
    await queryRunner.query(`ALTER TABLE "loyalty_programs" ADD "effectiveTo" date`);
    await queryRunner.query(`ALTER TABLE "loyalty_ledger" ADD "lotsUsed" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "loyalty_ledger" ADD "reversedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD "staleNotifiedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "opportunities" ADD "pooledAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(
      `ALTER TABLE "quotations" ADD "redeemPoints" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotations" ADD "redeemAmount" numeric(18,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD "redeemPoints" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales_orders" ADD "redeemAmount" numeric(18,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`ALTER TABLE "leads" ADD "territoryId" uuid`);
    await queryRunner.query(`ALTER TABLE "leads" ADD "productId" uuid`);
    await queryRunner.query(`ALTER TABLE "leads" ADD "matchedCustomerId" uuid`);
    await queryRunner.query(
      `ALTER TABLE "leads" ADD "signals" character varying array NOT NULL DEFAULT '{}'`,
    );
    await queryRunner.query(`ALTER TABLE "leads" ADD "bonusScore" integer NOT NULL DEFAULT '0'`);
    await queryRunner.query(`ALTER TABLE "leads" ADD "bant" jsonb`);
    await queryRunner.query(`ALTER TABLE "leads" ADD "overdueNotifiedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "leads" ADD "recallCount" integer NOT NULL DEFAULT '0'`);
    await queryRunner.query(`ALTER TABLE "message_logs" ADD "subject" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "message_logs" ADD "clickedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "message_logs" ADD "enrollmentId" uuid`);
    await queryRunner.query(`ALTER TABLE "message_logs" ADD "abTestId" uuid`);
    await queryRunner.query(`ALTER TABLE "message_logs" ADD "variant" character varying(1)`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_distributor_orders_client_ref" ON "distributor_orders"  ("clientRef") WHERE "isDeleted" = false AND "clientRef" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "call_agents" ADD CONSTRAINT "FK_10a26a82c213b45ebd12728efb1" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "calls" ADD CONSTRAINT "FK_f9e2013d657f8bc651d179de031" FOREIGN KEY ("agentEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "calls" ADD CONSTRAINT "FK_9829c27ecb0e486221f23de5a15" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "call_list_items" ADD CONSTRAINT "FK_f81b1bbc11c7cd328fd241906ec" FOREIGN KEY ("assigneeEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "automation_enrollments" ADD CONSTRAINT "FK_3e893ce587901b809b524381686" FOREIGN KEY ("scenarioId") REFERENCES "automation_scenarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "warranties" ADD CONSTRAINT "FK_31fbcb1ace70b39c2391fb33bb9" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "warranties" ADD CONSTRAINT "FK_48e37bcd4880c58ba222889a658" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "warranty_claims" ADD CONSTRAINT "FK_bd7b18629a0d02ed537e1fd6bba" FOREIGN KEY ("warrantyId") REFERENCES "warranties"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributor_bonuses" ADD CONSTRAINT "FK_a72fec0467e528daa70d8b141a5" FOREIGN KEY ("distributorId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "distributor_bonuses" DROP CONSTRAINT "FK_a72fec0467e528daa70d8b141a5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "warranty_claims" DROP CONSTRAINT "FK_bd7b18629a0d02ed537e1fd6bba"`,
    );
    await queryRunner.query(
      `ALTER TABLE "warranties" DROP CONSTRAINT "FK_48e37bcd4880c58ba222889a658"`,
    );
    await queryRunner.query(
      `ALTER TABLE "warranties" DROP CONSTRAINT "FK_31fbcb1ace70b39c2391fb33bb9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "automation_enrollments" DROP CONSTRAINT "FK_3e893ce587901b809b524381686"`,
    );
    await queryRunner.query(
      `ALTER TABLE "call_list_items" DROP CONSTRAINT "FK_f81b1bbc11c7cd328fd241906ec"`,
    );
    await queryRunner.query(`ALTER TABLE "calls" DROP CONSTRAINT "FK_9829c27ecb0e486221f23de5a15"`);
    await queryRunner.query(`ALTER TABLE "calls" DROP CONSTRAINT "FK_f9e2013d657f8bc651d179de031"`);
    await queryRunner.query(
      `ALTER TABLE "call_agents" DROP CONSTRAINT "FK_10a26a82c213b45ebd12728efb1"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ux_distributor_orders_client_ref"`);
    await queryRunner.query(`ALTER TABLE "message_logs" DROP COLUMN "variant"`);
    await queryRunner.query(`ALTER TABLE "message_logs" DROP COLUMN "abTestId"`);
    await queryRunner.query(`ALTER TABLE "message_logs" DROP COLUMN "enrollmentId"`);
    await queryRunner.query(`ALTER TABLE "message_logs" DROP COLUMN "clickedAt"`);
    await queryRunner.query(`ALTER TABLE "message_logs" DROP COLUMN "subject"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "recallCount"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "overdueNotifiedAt"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "bant"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "bonusScore"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "signals"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "matchedCustomerId"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "productId"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP COLUMN "territoryId"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "redeemAmount"`);
    await queryRunner.query(`ALTER TABLE "sales_orders" DROP COLUMN "redeemPoints"`);
    await queryRunner.query(`ALTER TABLE "quotations" DROP COLUMN "redeemAmount"`);
    await queryRunner.query(`ALTER TABLE "quotations" DROP COLUMN "redeemPoints"`);
    await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "pooledAt"`);
    await queryRunner.query(`ALTER TABLE "opportunities" DROP COLUMN "staleNotifiedAt"`);
    await queryRunner.query(`ALTER TABLE "loyalty_ledger" DROP COLUMN "reversedAt"`);
    await queryRunner.query(`ALTER TABLE "loyalty_ledger" DROP COLUMN "lotsUsed"`);
    await queryRunner.query(`ALTER TABLE "loyalty_programs" DROP COLUMN "effectiveTo"`);
    await queryRunner.query(`ALTER TABLE "distributor_orders" DROP COLUMN "verifiedByName"`);
    await queryRunner.query(`ALTER TABLE "distributor_orders" DROP COLUMN "verifiedAt"`);
    await queryRunner.query(`ALTER TABLE "distributor_orders" DROP COLUMN "clientRef"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "warrantyMonths"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "mergedIntoId"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "customerId"`);
    await queryRunner.query(`DROP INDEX "public"."ux_distributor_bonuses"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fbdf8a68b5a1376c296366737a"`);
    await queryRunner.query(`DROP TABLE "distributor_bonuses"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c0a395c39f4fe9b3fa41917fb0"`);
    await queryRunner.query(`DROP TABLE "distributor_bonus_schemes"`);
    await queryRunner.query(`DROP INDEX "public"."ux_warranty_claims_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_warranty_claims_warranty"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_06c385ca0b41e5fa030ffa51c4"`);
    await queryRunner.query(`DROP TABLE "warranty_claims"`);
    await queryRunner.query(`DROP INDEX "public"."ux_warranties_serial"`);
    await queryRunner.query(`DROP INDEX "public"."ix_warranties_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3c7cc2ff11a17c23f3faddeacb"`);
    await queryRunner.query(`DROP TABLE "warranties"`);
    await queryRunner.query(`DROP INDEX "public"."ix_notifications_user"`);
    await queryRunner.query(`DROP INDEX "public"."ix_notifications_push"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d3aa52a5a6ea86315c563d33b2"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP INDEX "public"."ux_user_devices_token"`);
    await queryRunner.query(`DROP INDEX "public"."ix_user_devices_user"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_eae8d986f873f1b8bf72eed32c"`);
    await queryRunner.query(`DROP TABLE "user_devices"`);
    await queryRunner.query(`DROP INDEX "public"."ix_customer_merge_requests_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0c43a0708e35d4243af6394f98"`);
    await queryRunner.query(`DROP TABLE "customer_merge_requests"`);
    await queryRunner.query(`DROP INDEX "public"."ux_lead_scoring_rules_signal"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ab7a733f7859bd5dfa4b9412d5"`);
    await queryRunner.query(`DROP TABLE "lead_scoring_rules"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5ef34b43ddf84a71574bf26b08"`);
    await queryRunner.query(`DROP TABLE "lead_assignment_rules"`);
    await queryRunner.query(`DROP INDEX "public"."ux_web_forms_key"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7beaa480a0d3a0f601b9fc2c74"`);
    await queryRunner.query(`DROP TABLE "web_forms"`);
    await queryRunner.query(`DROP INDEX "public"."ux_attribution_settings_year"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9c26fcb33fdbf86a7d246f460f"`);
    await queryRunner.query(`DROP TABLE "attribution_settings"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e77109621eab7e859644cd33b6"`);
    await queryRunner.query(`DROP TABLE "ab_tests"`);
    await queryRunner.query(`DROP INDEX "public"."ix_automation_step_logs"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c48f05a986b9018400b5d949e3"`);
    await queryRunner.query(`DROP TABLE "automation_step_logs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_automation_enrollments_running"`);
    await queryRunner.query(`DROP INDEX "public"."ix_automation_enrollments_next"`);
    await queryRunner.query(`DROP INDEX "public"."ix_automation_enrollments_ref"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6f1b7a9a2b837c419017ca3c53"`);
    await queryRunner.query(`DROP TABLE "automation_enrollments"`);
    await queryRunner.query(`DROP INDEX "public"."ux_automation_versions"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2d1eef5c5a1ce804877ed79efd"`);
    await queryRunner.query(`DROP TABLE "automation_versions"`);
    await queryRunner.query(`DROP INDEX "public"."ux_automation_scenarios_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dab7b6665940ab0cd4f2666c40"`);
    await queryRunner.query(`DROP TABLE "automation_scenarios"`);
    await queryRunner.query(`DROP INDEX "public"."ux_call_list_items"`);
    await queryRunner.query(`DROP INDEX "public"."ix_call_list_items_assignee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_04708b496b12143124acfaa442"`);
    await queryRunner.query(`DROP TABLE "call_list_items"`);
    await queryRunner.query(`DROP INDEX "public"."ux_call_lists_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_98c278493e3ee2a4d893841fd3"`);
    await queryRunner.query(`DROP TABLE "call_lists"`);
    await queryRunner.query(`DROP INDEX "public"."ix_call_recording_logs_call"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2a9f97ef06386515a25d00713c"`);
    await queryRunner.query(`DROP TABLE "call_recording_logs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_calls_provider"`);
    await queryRunner.query(`DROP INDEX "public"."ix_calls_phone"`);
    await queryRunner.query(`DROP INDEX "public"."ix_calls_customer"`);
    await queryRunner.query(`DROP INDEX "public"."ix_calls_agent"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_65a7b3a1500b4f571df3850c9a"`);
    await queryRunner.query(`DROP TABLE "calls"`);
    await queryRunner.query(`DROP INDEX "public"."ux_call_agents_employee"`);
    await queryRunner.query(`DROP INDEX "public"."ux_call_agents_extension"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3e4d1e3a83e240499a7dbaa89c"`);
    await queryRunner.query(`DROP TABLE "call_agents"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_951c926ef2e60725b4df18c7f9"`);
    await queryRunner.query(`DROP TABLE "call_center_settings"`);
  }
}
