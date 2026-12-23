import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitCrmSchema1797991434815 implements MigrationInterface {
  name = 'InitCrmSchema1797991434815';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(
      `CREATE TABLE "action_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "actorCode" character varying(100), "actorName" character varying(255) NOT NULL, "actionType" character varying(50) NOT NULL, "entityType" character varying(100) NOT NULL, "entityId" uuid NOT NULL, "description" text NOT NULL, "dataBefore" jsonb, "dataAfter" jsonb, CONSTRAINT "CHK_19b59f5efcf7ec4fbb3838c752" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_cc15d2a348eaf2e1e153055380c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dab9661a192df2e258073ce7e4" ON "action_logs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_10d92b765e7abe8548b8f57752" ON "action_logs"  ("entityId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_action_logs_entity" ON "action_logs"  ("entityType", "entityId", "createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "employees" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "fullName" character varying(255) NOT NULL, "gender" character varying(10) NOT NULL, "phone" character varying(20) NOT NULL, "email" character varying(255), "birthday" date, "avatarUrl" text, "description" text, CONSTRAINT "UQ_2f88c4dff473076e55ca2568d51" UNIQUE ("code"), CONSTRAINT "CHK_6ec580022459846e8543042358" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_b9535a98350d5b26e7eb0c26af4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8445e17918c75167af10cee43a" ON "employees"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" text, "permissionKeys" text, "apiAllowPaths" text, "apiDenyPaths" text, CONSTRAINT "UQ_f6d54f95c31b73fb1bdd8e91d0c" UNIQUE ("code"), CONSTRAINT "CHK_27459a17a1c8b327f3f5c014a7" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cfbfd00e3d24a5e9cc17568aef" ON "roles"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "userId" uuid NOT NULL, "roleId" uuid NOT NULL, "assignedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "description" text, CONSTRAINT "CHK_930cf1ba32507ca77ddf05fe61" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_8acd5cf26ebd158416f477de799" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_78797669f02fae5f99d3ad842c" ON "user_roles"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "username" character varying(100) NOT NULL, "password" character varying(255) NOT NULL, "isAdmin" boolean NOT NULL DEFAULT false, "employeeId" uuid, "isGoogle" boolean NOT NULL DEFAULT false, "googleAccountId" character varying(255), "isApple" boolean NOT NULL DEFAULT false, "appleAccountId" character varying(255), "fcmToken" character varying(500), "deviceName" character varying(255), "deviceModel" character varying(255), CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"), CONSTRAINT "CHK_a05f4dc634b6a90cea8114bc76" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f385e8f4417906af3804f77866" ON "users"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "userId" uuid NOT NULL, "accessToken" text, "refreshToken" text, "ipAddress" inet, "userAgent" text, "clientType" character varying(20) NOT NULL, "deviceId" character varying(100) NOT NULL, CONSTRAINT "CHK_5a962b360bc1b8449198784427" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_63764db9d9aaa4af33e07b2f4bf" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2ceba7bee636a1007195e63360" ON "user_tokens"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "verify_otp" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "otpCode" character varying(10) NOT NULL, "phone" character varying(20), "email" character varying(255), "sendMethod" character varying(10) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "error" text, CONSTRAINT "CHK_5dc7622c16a2617b09bd56e872" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_1d8c6eba132a28e15964f6e3f03" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5fc0a1176018184506aa41ec4e" ON "verify_otp"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lead_sources" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "channel" character varying(30) NOT NULL DEFAULT 'other', CONSTRAINT "CHK_f9dc418882a4c97380cb1b2a39" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_bc885a4409ec70ee5a810dbbd6f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fe27e06f6948bd2576c1b6171e" ON "lead_sources"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_lead_sources_code" ON "lead_sources"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "reason_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "appliesTo" character varying(30) NOT NULL, CONSTRAINT "CHK_8e9a6b4cda0c6517877976ca63" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_64e9bc3e20d2e61416a5134650f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ad974560ba5a88a06986164827" ON "reason_codes"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_reason_codes_applies_to_code" ON "reason_codes"  ("appliesTo", "code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_groups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), CONSTRAINT "CHK_5dd0da07050f516689fe89f9e3" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_e5017659e48fc8c387ed5e453e8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9da5eb2b52cc37cc8a8fe6855c" ON "customer_groups"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_customer_groups_code" ON "customer_groups"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "territories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "parentId" uuid, "managerEmployeeId" uuid, CONSTRAINT "CHK_d1f7375d0b6f7769e722aac7fe" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_5fd98f342e49509ee461d86f54f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e3bcfbbed48cd947b7558c524d" ON "territories"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_territories_code" ON "territories"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "customers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "customerType" character varying(20) NOT NULL, "taxCode" character varying(50), "customerGroupId" uuid, "territoryId" uuid, "leadSourceId" uuid, "ownerEmployeeId" uuid NOT NULL, "parentCustomerId" uuid, "channelRole" character varying(30) NOT NULL DEFAULT 'direct', "rank" character varying(50), "phone" character varying(20), "phoneNormalized" character varying(20), "email" character varying(255), "industry" character varying(100), "address" character varying(500), CONSTRAINT "CHK_d190aaf393a001b01dae318a46" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b198091bf08c606a83e68c2d40" ON "customers"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_customers_phone_normalized" ON "customers"  ("phoneNormalized") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_customers_tax_code" ON "customers"  ("taxCode") WHERE "isDeleted" = false AND "taxCode" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_customers_code" ON "customers"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "contacts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "customerId" uuid, "fullName" character varying(255) NOT NULL, "jobTitle" character varying(255), "buyingRole" character varying(30), "phone" character varying(20), "phoneNormalized" character varying(20), "email" character varying(255), "isPrimary" boolean NOT NULL DEFAULT false, CONSTRAINT "CHK_6cd62ef67d4bc3e92e7b5cabe2" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_b99cd40cfd66a99f1571f4f72e6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8da9f3abab38e3e0c6acb8b71a" ON "contacts"  ("createdDate") `,
    );
    await queryRunner.query(`CREATE INDEX "ix_contacts_email" ON "contacts"  ("email") `);
    await queryRunner.query(
      `CREATE INDEX "ix_contacts_phone_normalized" ON "contacts"  ("phoneNormalized") `,
    );
    await queryRunner.query(
      `CREATE TABLE "leads" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "fullName" character varying(255) NOT NULL, "companyName" character varying(255), "taxCode" character varying(50), "jobTitle" character varying(255), "phone" character varying(20), "phoneNormalized" character varying(20), "email" character varying(255), "need" text, "expectedAmount" numeric(18,2), "leadSourceId" uuid NOT NULL, "campaignId" uuid, "ownerEmployeeId" uuid, "score" integer NOT NULL DEFAULT '0', "rating" character varying(10), "status" character varying(20) NOT NULL DEFAULT 'new', "disqualifyReasonId" uuid, "nurtureUntil" date, "firstContactDueAt" TIMESTAMP WITH TIME ZONE, "firstContactedAt" TIMESTAMP WITH TIME ZONE, "convertedAt" TIMESTAMP WITH TIME ZONE, "convertedCustomerId" uuid, "convertedContactId" uuid, "convertedOpportunityId" uuid, CONSTRAINT "CHK_4ac46ebd0ecfd28e579dcf7f9c" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_f16b561c1d7107bd45195ae6a8" CHECK ("status" <> 'converted' OR ("convertedAt" IS NOT NULL AND "convertedCustomerId" IS NOT NULL)), CONSTRAINT "CHK_a221654ff3aba363017633a7cf" CHECK ("status" <> 'nurturing' OR "nurtureUntil" IS NOT NULL), CONSTRAINT "CHK_33e4baecf0629a02d411d5015c" CHECK ("status" <> 'disqualified' OR "disqualifyReasonId" IS NOT NULL), CONSTRAINT "PK_cd102ed7a9a4ca7d4d8bfeba406" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cd6a3c51fd4f585dfb33671e79" ON "leads"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_leads_status_owner" ON "leads"  ("status", "ownerEmployeeId") `,
    );
    await queryRunner.query(`CREATE INDEX "ix_leads_email" ON "leads"  ("email") `);
    await queryRunner.query(
      `CREATE INDEX "ix_leads_phone_normalized" ON "leads"  ("phoneNormalized") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_leads_code" ON "leads"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sales_stages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(500), "stageOrder" integer NOT NULL, "stageType" character varying(10) NOT NULL, "probability" numeric(7,4) NOT NULL, "entryCriteria" character varying(500), CONSTRAINT "CHK_6455f502a27067ba86d278e6df" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_ca381d11c62dfde5308e8cf4ef" CHECK ("stageType" <> 'lost' OR "probability" = 0), CONSTRAINT "CHK_e4a758670c60a74442a36d346d" CHECK ("stageType" <> 'won' OR "probability" = 100), CONSTRAINT "CHK_2e70004528b9901ed838a58b13" CHECK ("probability" BETWEEN 0 AND 100), CONSTRAINT "PK_cb288d6ac50bed5b994c257210e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9b8cbc19daf3d413e8379c3548" ON "sales_stages"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_stages_stage_order" ON "sales_stages"  ("stageOrder") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sales_stages_code" ON "sales_stages"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "opportunities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "customerId" uuid NOT NULL, "contactId" uuid, "salesStageId" uuid NOT NULL, "opportunityType" character varying(20) NOT NULL DEFAULT 'new', "amount" numeric(18,2) NOT NULL, "probability" numeric(7,4) NOT NULL, "forecastCategory" character varying(20) NOT NULL DEFAULT 'pipeline', "expectedCloseDate" date NOT NULL, "closeDateChangeCount" integer NOT NULL DEFAULT '0', "nextStep" character varying(500), "nextStepDate" date, "ownerEmployeeId" uuid NOT NULL, "leadSourceId" uuid, "campaignId" uuid, "status" character varying(10) NOT NULL DEFAULT 'open', "closedAt" TIMESTAMP WITH TIME ZONE, "lostReasonId" uuid, "competitor" character varying(255), CONSTRAINT "CHK_7c3c94ea34ffef25ec90e2cca0" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_bd172f6fd143b9a2b399016927" CHECK ("status" <> 'lost' OR "lostReasonId" IS NOT NULL), CONSTRAINT "CHK_75adfc7f3fb3d4658b95b0c30f" CHECK ("status" = 'open' OR "closedAt" IS NOT NULL), CONSTRAINT "CHK_ac6aa45541bf08bd3ff1052403" CHECK ("probability" BETWEEN 0 AND 100), CONSTRAINT "CHK_ed15254ce0e5af883035be05cd" CHECK ("amount" >= 0), CONSTRAINT "PK_4bd9cd12ddc0ff48a5a97ddebce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_32564e0d931810697341b2c7a3" ON "opportunities"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_opportunities_owner_status_close" ON "opportunities"  ("ownerEmployeeId", "status", "expectedCloseDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_opportunities_code" ON "opportunities"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "opportunity_stage_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "opportunityId" uuid NOT NULL, "fromStageId" uuid, "toStageId" uuid NOT NULL, "changedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "changedBy" uuid NOT NULL, "amount" numeric(18,2) NOT NULL, "probability" numeric(7,4) NOT NULL, "note" character varying(500), CONSTRAINT "CHK_797ba279b02cb21c6f44b0aa98" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_6f616e0b0b3a30b8752490b3a55" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c0ccc737404d95535595adbd3a" ON "opportunity_stage_logs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_opportunity_stage_logs_opportunity" ON "opportunity_stage_logs"  ("opportunityId", "changedAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "app_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "settingKey" character varying(100) NOT NULL, "tab" character varying(50) NOT NULL, "fieldType" character varying(20) NOT NULL, "value" text, CONSTRAINT "UQ_4e66ab076f1ce15ead9dcf8b4b7" UNIQUE ("settingKey"), CONSTRAINT "CHK_d26ca4a9dca96085dfb713b5e7" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_4800b266ba790931744b3e53a74" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_99ec461fc73ce4737bc9aeca54" ON "app_settings"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "number_series" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "docType" character varying(50) NOT NULL, "prefix" character varying(20) NOT NULL, "periodKey" character varying(20) NOT NULL, "nextNumber" integer NOT NULL DEFAULT '1', "padding" integer NOT NULL DEFAULT '5', CONSTRAINT "CHK_d717dbbd109ebaec7df9164957" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_4ab7ce9888b5100b4e1eb8a070" CHECK ("nextNumber" > 0), CONSTRAINT "PK_e3837113721d0cbe3862a70a554" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f0915001e9c49caa7f33385d5b" ON "number_series"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_number_series_doc_type_period" ON "number_series"  ("docType", "periodKey") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" ADD CONSTRAINT "FK_472b25323af01488f1f66a06b67" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" ADD CONSTRAINT "FK_86033897c009fcca8b6505d6be2" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_a7191f881489123fab6c8e52738" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_tokens" ADD CONSTRAINT "FK_92ce9a299624e4c4ffd99b645b6" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "territories" ADD CONSTRAINT "FK_b5dacd7a7063b4dd0c46c6065d8" FOREIGN KEY ("parentId") REFERENCES "territories"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "territories" ADD CONSTRAINT "FK_180af31e2ed89d6d09c3793cd81" FOREIGN KEY ("managerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "FK_879b6c2f0346d8e8e0d2effdbfb" FOREIGN KEY ("customerGroupId") REFERENCES "customer_groups"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "FK_551dce72e8449b8afe434779701" FOREIGN KEY ("territoryId") REFERENCES "territories"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "FK_0c1b302ba6dc967818f5110abbc" FOREIGN KEY ("leadSourceId") REFERENCES "lead_sources"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "FK_7bb1d0ab3a0becd17008c52aaa7" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "FK_b3d774c2e1bac0cad265e69c2c8" FOREIGN KEY ("parentCustomerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "contacts" ADD CONSTRAINT "FK_f418137d00d8b5a598400bbf57a" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "leads" ADD CONSTRAINT "FK_c8730c40c56774366526f560792" FOREIGN KEY ("leadSourceId") REFERENCES "lead_sources"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "leads" ADD CONSTRAINT "FK_c9b7cdf8a7b171302878be3ecd4" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "leads" ADD CONSTRAINT "FK_5a880647f4a635554a553a496e5" FOREIGN KEY ("disqualifyReasonId") REFERENCES "reason_codes"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_e2c4f44d798310be0090da56567" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_92cf2364809f569050524c72915" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_5960cb2cb63750f921365e2a049" FOREIGN KEY ("salesStageId") REFERENCES "sales_stages"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_08566f30752ac7bbb78ba4c7e90" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_db8e94d3623be4f69bbc3bcb345" FOREIGN KEY ("leadSourceId") REFERENCES "lead_sources"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" ADD CONSTRAINT "FK_ec6df2a4e224fc714733ea2faeb" FOREIGN KEY ("lostReasonId") REFERENCES "reason_codes"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunity_stage_logs" ADD CONSTRAINT "FK_fd995159d16469bb24b1c00474e" FOREIGN KEY ("opportunityId") REFERENCES "opportunities"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "opportunity_stage_logs" DROP CONSTRAINT "FK_fd995159d16469bb24b1c00474e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_ec6df2a4e224fc714733ea2faeb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_db8e94d3623be4f69bbc3bcb345"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_08566f30752ac7bbb78ba4c7e90"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_5960cb2cb63750f921365e2a049"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_92cf2364809f569050524c72915"`,
    );
    await queryRunner.query(
      `ALTER TABLE "opportunities" DROP CONSTRAINT "FK_e2c4f44d798310be0090da56567"`,
    );
    await queryRunner.query(`ALTER TABLE "leads" DROP CONSTRAINT "FK_5a880647f4a635554a553a496e5"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP CONSTRAINT "FK_c9b7cdf8a7b171302878be3ecd4"`);
    await queryRunner.query(`ALTER TABLE "leads" DROP CONSTRAINT "FK_c8730c40c56774366526f560792"`);
    await queryRunner.query(
      `ALTER TABLE "contacts" DROP CONSTRAINT "FK_f418137d00d8b5a598400bbf57a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "FK_b3d774c2e1bac0cad265e69c2c8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "FK_7bb1d0ab3a0becd17008c52aaa7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "FK_0c1b302ba6dc967818f5110abbc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "FK_551dce72e8449b8afe434779701"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "FK_879b6c2f0346d8e8e0d2effdbfb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "territories" DROP CONSTRAINT "FK_180af31e2ed89d6d09c3793cd81"`,
    );
    await queryRunner.query(
      `ALTER TABLE "territories" DROP CONSTRAINT "FK_b5dacd7a7063b4dd0c46c6065d8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_tokens" DROP CONSTRAINT "FK_92ce9a299624e4c4ffd99b645b6"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "FK_a7191f881489123fab6c8e52738"`);
    await queryRunner.query(
      `ALTER TABLE "user_roles" DROP CONSTRAINT "FK_86033897c009fcca8b6505d6be2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" DROP CONSTRAINT "FK_472b25323af01488f1f66a06b67"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ux_number_series_doc_type_period"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f0915001e9c49caa7f33385d5b"`);
    await queryRunner.query(`DROP TABLE "number_series"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_99ec461fc73ce4737bc9aeca54"`);
    await queryRunner.query(`DROP TABLE "app_settings"`);
    await queryRunner.query(`DROP INDEX "public"."ix_opportunity_stage_logs_opportunity"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c0ccc737404d95535595adbd3a"`);
    await queryRunner.query(`DROP TABLE "opportunity_stage_logs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_opportunities_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_opportunities_owner_status_close"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_32564e0d931810697341b2c7a3"`);
    await queryRunner.query(`DROP TABLE "opportunities"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_stages_code"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sales_stages_stage_order"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9b8cbc19daf3d413e8379c3548"`);
    await queryRunner.query(`DROP TABLE "sales_stages"`);
    await queryRunner.query(`DROP INDEX "public"."ux_leads_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_leads_phone_normalized"`);
    await queryRunner.query(`DROP INDEX "public"."ix_leads_email"`);
    await queryRunner.query(`DROP INDEX "public"."ix_leads_status_owner"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cd6a3c51fd4f585dfb33671e79"`);
    await queryRunner.query(`DROP TABLE "leads"`);
    await queryRunner.query(`DROP INDEX "public"."ix_contacts_phone_normalized"`);
    await queryRunner.query(`DROP INDEX "public"."ix_contacts_email"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8da9f3abab38e3e0c6acb8b71a"`);
    await queryRunner.query(`DROP TABLE "contacts"`);
    await queryRunner.query(`DROP INDEX "public"."ux_customers_code"`);
    await queryRunner.query(`DROP INDEX "public"."ux_customers_tax_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_customers_phone_normalized"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b198091bf08c606a83e68c2d40"`);
    await queryRunner.query(`DROP TABLE "customers"`);
    await queryRunner.query(`DROP INDEX "public"."ux_territories_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e3bcfbbed48cd947b7558c524d"`);
    await queryRunner.query(`DROP TABLE "territories"`);
    await queryRunner.query(`DROP INDEX "public"."ux_customer_groups_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9da5eb2b52cc37cc8a8fe6855c"`);
    await queryRunner.query(`DROP TABLE "customer_groups"`);
    await queryRunner.query(`DROP INDEX "public"."ux_reason_codes_applies_to_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ad974560ba5a88a06986164827"`);
    await queryRunner.query(`DROP TABLE "reason_codes"`);
    await queryRunner.query(`DROP INDEX "public"."ux_lead_sources_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fe27e06f6948bd2576c1b6171e"`);
    await queryRunner.query(`DROP TABLE "lead_sources"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5fc0a1176018184506aa41ec4e"`);
    await queryRunner.query(`DROP TABLE "verify_otp"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_2ceba7bee636a1007195e63360"`);
    await queryRunner.query(`DROP TABLE "user_tokens"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f385e8f4417906af3804f77866"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_78797669f02fae5f99d3ad842c"`);
    await queryRunner.query(`DROP TABLE "user_roles"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cfbfd00e3d24a5e9cc17568aef"`);
    await queryRunner.query(`DROP TABLE "roles"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8445e17918c75167af10cee43a"`);
    await queryRunner.query(`DROP TABLE "employees"`);
    await queryRunner.query(`DROP INDEX "public"."idx_action_logs_entity"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_10d92b765e7abe8548b8f57752"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dab9661a192df2e258073ce7e4"`);
    await queryRunner.query(`DROP TABLE "action_logs"`);
  }
}
