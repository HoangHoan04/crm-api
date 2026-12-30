import { MigrationInterface, QueryRunner } from 'typeorm';

export class V2Care1798631890957 implements MigrationInterface {
  name = 'V2Care1798631890957';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "kb_articles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "title" character varying(255) NOT NULL, "slug" character varying(150) NOT NULL, "category" character varying(100) NOT NULL DEFAULT '', "content" text NOT NULL, "keywords" character varying(500), "visibility" character varying(10) NOT NULL DEFAULT 'internal', "viewCount" integer NOT NULL DEFAULT '0', "useCount" integer NOT NULL DEFAULT '0', "helpfulYes" integer NOT NULL DEFAULT '0', "helpfulNo" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_708b536a411fa4418ef50f8b4f" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_a24821b119be612f2ab4d58f0a" CHECK ("visibility" IN ('internal','public')), CONSTRAINT "PK_ffb01b096d72350aa97d1d0cb14" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5a148b48bef89ca070451742df" ON "kb_articles"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_kb_articles_slug" ON "kb_articles"  ("slug") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "nps_surveys" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "name" character varying(255) NOT NULL, "question" character varying(500) NOT NULL, "channel" character varying(10) NOT NULL, "message" text NOT NULL, "customerGroupId" uuid, "boughtWithinMonths" integer NOT NULL DEFAULT '12', "cooldownDays" integer NOT NULL DEFAULT '90', "lowScore" integer NOT NULL DEFAULT '6', "status" character varying(10) NOT NULL DEFAULT 'draft', "startedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_29369226728f77849587e6e4e7" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_98adf62e93e9e37eb0db26b02c" CHECK ("channel" IN ('email','sms','zalo')), CONSTRAINT "CHK_771cc8bd461a17de262f261d90" CHECK ("status" IN ('draft','sending','done')), CONSTRAINT "PK_6482890fe8869682e4735784465" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_38dff9e993202236c12848d3a7" ON "nps_surveys"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "nps_invites" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "surveyId" uuid NOT NULL, "customerId" uuid NOT NULL, "token" character varying(64) NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'pending', "blockReason" character varying(30), "sentAt" TIMESTAMP WITH TIME ZONE, "score" integer, "comment" text, "answeredAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_e6335ff73e2eaf80ff0b9728f0" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_e52d8479049b1a23a1f0fe1eed" CHECK ("score" IS NULL OR "score" BETWEEN 0 AND 10), CONSTRAINT "PK_0862da9f0a284867f9b502510b9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9b8a4080556f1818864a939290" ON "nps_invites"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_nps_invites_customer" ON "nps_invites"  ("customerId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_nps_invites_status" ON "nps_invites"  ("surveyId", "status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_nps_invites_customer" ON "nps_invites"  ("surveyId", "customerId") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_nps_invites_token" ON "nps_invites"  ("token") `,
    );
    await queryRunner.query(
      `CREATE TABLE "membership_tiers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "code" character varying(50) NOT NULL, "name" character varying(100) NOT NULL, "minRevenue" numeric(18,2) NOT NULL, "pointMultiplier" numeric(4,2) NOT NULL DEFAULT '1', "benefits" text, "color" character varying(9) NOT NULL DEFAULT '#6b7280', CONSTRAINT "CHK_dbedcba0889b2a969f5fb87e54" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "CHK_1d1f8ef958de89db303422d819" CHECK ("pointMultiplier" >= 1 AND "pointMultiplier" <= 10), CONSTRAINT "PK_a0179193618912cc1ad6d3c2553" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9b71921d7c3ead329f42521ca7" ON "membership_tiers"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_membership_tiers_min" ON "membership_tiers"  ("minRevenue") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "ux_membership_tiers_code" ON "membership_tiers"  ("code") WHERE "isDeleted" = false`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_tier_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdBy" uuid NOT NULL, "createdDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedBy" uuid, "updatedDate" TIMESTAMP WITH TIME ZONE DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, "deletedAt" TIMESTAMP WITH TIME ZONE, "deletedBy" uuid, "version" integer NOT NULL DEFAULT '1', "customerId" uuid NOT NULL, "fromTierId" uuid, "toTierId" uuid, "revenue" numeric(18,2) NOT NULL, "source" character varying(10) NOT NULL, "note" character varying(500), CONSTRAINT "CHK_62c5737f23a03a703c96648939" CHECK (("isDeleted" AND "deletedAt" IS NOT NULL) OR (NOT "isDeleted" AND "deletedAt" IS NULL AND "deletedBy" IS NULL)), CONSTRAINT "PK_35a2607f4238996876e6e9a8303" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_683e84570d28c23912e7a42106" ON "customer_tier_logs"  ("createdDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_customer_tier_logs_customer" ON "customer_tier_logs"  ("customerId", "createdDate") `,
    );
    await queryRunner.query(`ALTER TABLE "customers" ADD "tierId" uuid`);
    await queryRunner.query(`ALTER TABLE "customers" ADD "tierHoldUntil" date`);
    await queryRunner.query(
      `ALTER TABLE "loyalty_ledger" ADD "multiplier" numeric(4,2) NOT NULL DEFAULT '1'`,
    );
    await queryRunner.query(`ALTER TABLE "promotions" ADD "minTierId" uuid`);
    await queryRunner.query(
      `ALTER TABLE "nps_invites" ADD CONSTRAINT "FK_3f265cf165595c536656a5e59a0" FOREIGN KEY ("surveyId") REFERENCES "nps_surveys"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "nps_invites" ADD CONSTRAINT "FK_0c74c03fcae839a08f1a5eeb360" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "nps_invites" DROP CONSTRAINT "FK_0c74c03fcae839a08f1a5eeb360"`,
    );
    await queryRunner.query(
      `ALTER TABLE "nps_invites" DROP CONSTRAINT "FK_3f265cf165595c536656a5e59a0"`,
    );
    await queryRunner.query(`ALTER TABLE "promotions" DROP COLUMN "minTierId"`);
    await queryRunner.query(`ALTER TABLE "loyalty_ledger" DROP COLUMN "multiplier"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "tierHoldUntil"`);
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "tierId"`);
    await queryRunner.query(`DROP INDEX "public"."ix_customer_tier_logs_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_683e84570d28c23912e7a42106"`);
    await queryRunner.query(`DROP TABLE "customer_tier_logs"`);
    await queryRunner.query(`DROP INDEX "public"."ux_membership_tiers_code"`);
    await queryRunner.query(`DROP INDEX "public"."ux_membership_tiers_min"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9b71921d7c3ead329f42521ca7"`);
    await queryRunner.query(`DROP TABLE "membership_tiers"`);
    await queryRunner.query(`DROP INDEX "public"."ux_nps_invites_token"`);
    await queryRunner.query(`DROP INDEX "public"."ux_nps_invites_customer"`);
    await queryRunner.query(`DROP INDEX "public"."ix_nps_invites_status"`);
    await queryRunner.query(`DROP INDEX "public"."ix_nps_invites_customer"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9b8a4080556f1818864a939290"`);
    await queryRunner.query(`DROP TABLE "nps_invites"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_38dff9e993202236c12848d3a7"`);
    await queryRunner.query(`DROP TABLE "nps_surveys"`);
    await queryRunner.query(`DROP INDEX "public"."ux_kb_articles_slug"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_5a148b48bef89ca070451742df"`);
    await queryRunner.query(`DROP TABLE "kb_articles"`);
  }
}
