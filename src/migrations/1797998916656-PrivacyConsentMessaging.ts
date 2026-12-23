import { MigrationInterface, QueryRunner } from 'typeorm';

export class PrivacyConsentMessaging1797998916656 implements MigrationInterface {
  name = 'PrivacyConsentMessaging1797998916656';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "consents" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "subjectType" character varying(20) NOT NULL, "subjectId" uuid NOT NULL, "channel" character varying(20) NOT NULL, "purpose" character varying(20) NOT NULL, "status" character varying(20) NOT NULL, "grantedAt" TIMESTAMP WITH TIME ZONE, "revokedAt" TIMESTAMP WITH TIME ZONE, "source" character varying(30) NOT NULL, "consentText" text, "evidence" character varying(500), CONSTRAINT "CHK_a929d9d8d42a6537c2de093316" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_9efc68eb6aba7d638fb6ea034dd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_27d63ad3b60ee23969871cb59b" ON "consents"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_consents_subject" ON "consents"  ("subjectType", "subjectId", "channel", "purpose") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "consent_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "consentId" uuid NOT NULL, "action" character varying(20) NOT NULL, "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL, "source" character varying(30) NOT NULL, "consentText" text, "evidence" character varying(500), "actorName" character varying(255), CONSTRAINT "CHK_5eb6f13c012b720cc0dc82d820" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_40ecc066035b8a4e5a6dcdfb46e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_882ffaa02f9dd5f1c5a5b1c280" ON "consent_events"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_consent_events_consent" ON "consent_events"  ("consentId", "occurredAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "do_not_contact" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "channel" character varying(20) NOT NULL, "address" character varying(255) NOT NULL, "source" character varying(30) NOT NULL, "note" character varying(500), CONSTRAINT "CHK_b08c81948066f0b193eb14fad8" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_a11e73d92d8fe597c7acfb31211" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9bec812cbcdf8112bcb06fc5fa" ON "do_not_contact"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_do_not_contact" ON "do_not_contact"  ("channel", "address") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "sending_rules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "channel" character varying(20) NOT NULL, "maxPer24h" integer NOT NULL, "allowedFrom" character varying(5), "allowedTo" character varying(5), "effectiveFrom" date NOT NULL, "effectiveTo" date, "legalBasis" character varying(255), CONSTRAINT "CHK_7ad15171d9a5a090d1dd783916" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_fb11161ee9e2fd305f13ad8e9d9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1e49f022b619f88bd9535042e4" ON "sending_rules"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_sending_rules_from" ON "sending_rules"  ("channel", "effectiveFrom") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "campaigns" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(255) NOT NULL, "channel" character varying(20) NOT NULL, "purpose" character varying(20) NOT NULL DEFAULT 'marketing', "messageBody" text NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'draft', "startDate" date, "endDate" date, "budget" numeric(18,2) NOT NULL DEFAULT '0', "ownerEmployeeId" uuid NOT NULL, CONSTRAINT "CHK_1f2b9573c4c98848c8735d2220" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_831e3fcd4fc45b4e4c3f57a9ee4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c343f4a3e73d074a5891f2537c" ON "campaigns"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_campaigns_code" ON "campaigns"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "campaign_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "campaignId" uuid NOT NULL, "subjectType" character varying(20) NOT NULL, "subjectId" uuid NOT NULL, "displayName" character varying(255) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'pending', "blockReason" character varying(30), "sentAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_070073732ccef4ae96c16c81cd" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_f12bb68ba9a45b693cc3ca11905" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_961bc430c7020b63bd33e8a1dc" ON "campaign_members"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_campaign_members" ON "campaign_members"  ("campaignId", "subjectType", "subjectId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "message_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "channel" character varying(20) NOT NULL, "purpose" character varying(20) NOT NULL, "subjectType" character varying(20) NOT NULL, "subjectId" uuid NOT NULL, "address" character varying(255), "campaignId" uuid, "body" text NOT NULL, "sentAt" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying(20) NOT NULL, "blockReason" character varying(30), "providerMessageId" character varying(100), CONSTRAINT "CHK_78fc3c2e44150f7ef1ac08b441" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_f0aae0d876a96fa1da0a1b97444" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a29b2bc57ec90f2e6319dc6ab2" ON "message_logs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_message_logs_subject" ON "message_logs"  ("subjectType", "subjectId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_message_logs_address" ON "message_logs"  ("channel", "address", "sentAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "data_subject_requests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "subjectType" character varying(20) NOT NULL, "subjectId" uuid NOT NULL, "subjectName" character varying(255) NOT NULL, "requestType" character varying(20) NOT NULL, "channel" character varying(30) NOT NULL, "detail" text, "involvesProcessor" boolean NOT NULL DEFAULT false, "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "ackDueAt" TIMESTAMP WITH TIME ZONE NOT NULL, "dueAt" TIMESTAMP WITH TIME ZONE NOT NULL, "extendedDueAt" TIMESTAMP WITH TIME ZONE, "extensionReason" character varying(500), "status" character varying(20) NOT NULL DEFAULT 'new', "acknowledgedAt" TIMESTAMP WITH TIME ZONE, "completedAt" TIMESTAMP WITH TIME ZONE, "resultNote" text, "handlerEmployeeId" uuid, CONSTRAINT "CHK_a60c421c0a94e32f8a5443317a" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_7bd74287e894f1a89709e8fc120" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_11d243e096736125b6c88e0332" ON "data_subject_requests"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_dsr_status_due" ON "data_subject_requests"  ("status", "dueAt") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_dsr_code" ON "data_subject_requests"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `ALTER TABLE "consent_events" ADD CONSTRAINT "FK_445cabb224cc3d1717c7bff2d71" FOREIGN KEY ("consentId") REFERENCES "consents"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "campaigns" ADD CONSTRAINT "FK_b59c5f0714e5b6bdd9a903a1078" FOREIGN KEY ("ownerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "data_subject_requests" ADD CONSTRAINT "FK_1a2347567f50207dd90c585f0ab" FOREIGN KEY ("handlerEmployeeId") REFERENCES "employees"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "data_subject_requests" DROP CONSTRAINT "FK_1a2347567f50207dd90c585f0ab"`,
    );
    await queryRunner.query(
      `ALTER TABLE "campaigns" DROP CONSTRAINT "FK_b59c5f0714e5b6bdd9a903a1078"`,
    );
    await queryRunner.query(
      `ALTER TABLE "consent_events" DROP CONSTRAINT "FK_445cabb224cc3d1717c7bff2d71"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ux_dsr_code"`);
    await queryRunner.query(`DROP INDEX "public"."ix_dsr_status_due"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_11d243e096736125b6c88e0332"`);
    await queryRunner.query(`DROP TABLE "data_subject_requests"`);
    await queryRunner.query(`DROP INDEX "public"."ix_message_logs_address"`);
    await queryRunner.query(`DROP INDEX "public"."ix_message_logs_subject"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a29b2bc57ec90f2e6319dc6ab2"`);
    await queryRunner.query(`DROP TABLE "message_logs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_campaign_members"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_961bc430c7020b63bd33e8a1dc"`);
    await queryRunner.query(`DROP TABLE "campaign_members"`);
    await queryRunner.query(`DROP INDEX "public"."ux_campaigns_code"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_c343f4a3e73d074a5891f2537c"`);
    await queryRunner.query(`DROP TABLE "campaigns"`);
    await queryRunner.query(`DROP INDEX "public"."ux_sending_rules_from"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_1e49f022b619f88bd9535042e4"`);
    await queryRunner.query(`DROP TABLE "sending_rules"`);
    await queryRunner.query(`DROP INDEX "public"."ux_do_not_contact"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9bec812cbcdf8112bcb06fc5fa"`);
    await queryRunner.query(`DROP TABLE "do_not_contact"`);
    await queryRunner.query(`DROP INDEX "public"."ix_consent_events_consent"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_882ffaa02f9dd5f1c5a5b1c280"`);
    await queryRunner.query(`DROP TABLE "consent_events"`);
    await queryRunner.query(`DROP INDEX "public"."ux_consents_subject"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_27d63ad3b60ee23969871cb59b"`);
    await queryRunner.query(`DROP TABLE "consents"`);
  }
}
